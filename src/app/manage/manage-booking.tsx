"use client";
import {Feedback,useWords,Required} from "@/i18n/provider";
import {useEffect,useState} from "react";
import {BookingTicket} from "@/components/booking-ticket";
import {bookingAction,remember,money,type BookingQuote,type Booking,type Credential,type Access} from "@/lib/booking/client";
type Slot={slot_start:string;occupancy:string};
async function restoreTicket(owned?:{id:string;scope:string}){
 if(owned){
  try{return {credential:owned,booking:await bookingAction(owned,"ticket",crypto.randomUUID()),message:""};}
  catch{return {credential:null,booking:null,message:"This ticket is unavailable. Check your account."};}
 }
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search),id=hash.get("id")??query.get("id");
 let credential:Credential|null=null;
 try{
  if(id&&hash.get("key")?.match(/^[A-Za-z0-9_-]{43}$/)){credential={id,token:hash.get("key")!};remember(credential);history.replaceState(null,"",location.pathname+"?id="+encodeURIComponent(id));}
  else if(id)credential=JSON.parse(sessionStorage.getItem("bookey-ticket-"+id)??"null");
 }catch{}
 if(!credential)return {credential:null,booking:null,message:"Open the private manage link from your confirmation to view this booking."};
 try{return {credential,booking:await bookingAction(credential,"ticket",crypto.randomUUID()),message:""};}
 catch{return {credential:null,booking:null,message:"This private link is invalid or unavailable. Contact FOUXER for help."};}
}
export function ManageBooking({ticketOnly=false,owned}:{ticketOnly?:boolean;owned?:{id:string;scope:string}}){
 const tr=useWords();
 const [credential,setCredential]=useState<Access|null>(null),[booking,setBooking]=useState<Booking|null>(null);
 const [message,setMessage]=useState("Loading your booking…"),[busy,setBusy]=useState(false);
 const [quote,setQuote]=useState<BookingQuote|null>(null);
 const [date,setDate]=useState(""),[slots,setSlots]=useState<Slot[]>([]),[start,setStart]=useState("");
 useEffect(()=>{
  let active=true;
  restoreTicket(owned).then(result=>{if(active){setCredential(result.credential);setBooking(result.booking);setMessage(result.message);}});
  return ()=>{active=false;};
 },[owned]);
 async function run(work:()=>Promise<void>){
  setBusy(true);setMessage("");
  try{await work();}catch(e){
   const errors:Record<string,string>={slot_conflict:"That time is unavailable. Your original booking is unchanged.",policy_window:"The booking is inside its change deadline. Contact the venue.",unknown_booking:"This private link is invalid.",invalid_transition:"This booking cannot be changed in its current state.",quote_changed:"The price changed. Find new times and review the updated quote.",party_required:"This historical booking has no saved player count. Contact the venue before changing to per-player pricing.",pay_at_venue_disabled:"This venue is not accepting new pay-at-venue confirmations. Contact the venue for help."};
   if(owned){setMessage((e as Error).message);return;}
   setMessage(errors[e instanceof Error?e.message:""]??"The request was not completed. Retry the same action.");
  }finally{setBusy(false);}
 }
 async function change(action:"cancel"|"move",fields:object={}){
  if(!credential)return;
  const storage=(owned?"bookey-account-operation-":"bookey-operation-")+credential.id+"-"+action,payload=JSON.stringify(fields);
  let saved:{key:string;payload:string}|null=null;try{saved=JSON.parse(sessionStorage.getItem(storage)??"null");}catch{}
  const key=saved?.payload===payload?saved.key:crypto.randomUUID();
  sessionStorage.setItem(storage,JSON.stringify({key,payload}));
  const result=await bookingAction(credential,action,key,fields);setBooking(result);setMessage(action==="cancel"?"Booking cancelled.":"Booking moved.");
  // Retain the operation key after success, so another submission recovers the same response.
 }
 const canChange=booking&&["held","confirmed"].includes(booking.state)&&!["checked_in","no_show","completed"].includes(booking.desk??"");
 return <><p role="status"><Feedback text={message}/></p>{booking&&credential&&<>
  <BookingTicket booking={booking} credential={credential}/>
  {!ticketOnly&&<section className="booking-management"><h2><Required en={"Booking policy"}/></h2><p><Required en={"Changes and cancellation are available until"}/> {booking.noticeMinutes} <Required en={"minutes before the booked start. A move keeps this policy and service fee, and uses the destination venue price."}/></p>
   <p><Required en={"Any collected amount stays on the record. Amounts due back after cancellation or a lower-price move require an offline refund review; Bookey does not send refunds."}/></p>
   {canChange&&<><button className="button button-quiet" disabled={busy} onClick={()=>void run(()=>change("cancel"))}><Required en={"Cancel booking"}/></button>
    <h2><Required en={"Reschedule"}/></h2><form onSubmit={e=>{e.preventDefault();void run(async()=>{
     const free=await bookingAction<Slot[]>(credential,"moveOptions",crypto.randomUUID(),{date});setQuote(null);setSlots(free);setStart(free[0]?.slot_start??"");if(!free.length)setMessage("No available times for this date.");
    });}}><label><Required en={"New date"}/><input type="date" required value={date} onChange={e=>{setDate(e.target.value);setSlots([]);setQuote(null);setStart("");}}/></label><button className="button button-primary" disabled={busy}><Required en={"Find new times"}/></button></form>
    {slots.length>0&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{
      if(!quote)setQuote(await bookingAction<BookingQuote>(credential,"moveQuote",crypto.randomUUID(),{resource:booking.resource,start}));
      else {await change("move",{resource:booking.resource,start,quoteRevision:quote.revision});setSlots([]);setQuote(null);}
     });}}>
     <label><Required en={"New start time"}/><select value={start} onChange={e=>{setStart(e.target.value);setQuote(null);}}>{slots.map(s=><option key={s.slot_start} value={s.slot_start}>{new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Colombo"}).format(new Date(s.slot_start))}</option>)}</select></label>
     <p>Your saved {booking.durationMinutes}<Required en={"-minute duration, party and add-ons remain unchanged. The destination base uses current pricing; recorded payments carry over."}/></p>
     {quote&&<section aria-label={tr("Reschedule quote")}><h3><Required en={"Reschedule quote"}/></h3><dl>
      <div><dt><Required en={"New base price"}/></dt><dd>{money(Number(quote.baseMinor))}</dd></div><div><dt><Required en={"Saved add-ons"}/></dt><dd>{money(Number(quote.addonsMinor))}</dd></div>
      <div><dt><Required en={"Saved service fee"}/></dt><dd>{money(Number(quote.feeMinor))}</dd></div><div><dt><Required en={"New total"}/></dt><dd>{money(Number(quote.totalMinor))}</dd></div>
      <div><dt><Required en={"Offline refund review"}/></dt><dd>{money(Number(quote.refundDueMinor??0))}</dd></div></dl></section>}
     <button className="button button-primary" disabled={busy}>{tr(quote?"Move to selected time":"Review reschedule quote")}</button>
    </form>}</>}
  </section>}
 </>}</>;
}
