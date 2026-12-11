"use client";
import {useEffect,useState} from "react";
import {BookingTicket} from "@/components/booking-ticket";
import {bookingAction,remember,type Booking,type Credential} from "@/lib/booking/client";
type Slot={slot_start:string;occupancy:string};
export function ManageBooking({ticketOnly=false}:{ticketOnly?:boolean}){
 const [credential,setCredential]=useState<Credential|null>(null),[booking,setBooking]=useState<Booking|null>(null);
 const [message,setMessage]=useState("Loading your booking…"),[busy,setBusy]=useState(false);
 const [date,setDate]=useState(""),[slots,setSlots]=useState<Slot[]>([]),[start,setStart]=useState("");
 useEffect(()=>{
  let active=true;
  const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search),id=hash.get("id")??query.get("id");
  let c:Credential|null=null;
  try{
   if(id&&hash.get("key")?.match(/^[A-Za-z0-9_-]{43}$/)){c={id,token:hash.get("key")!};remember(c);history.replaceState(null,"",location.pathname+"?id="+encodeURIComponent(id));}
   else if(id)c=JSON.parse(sessionStorage.getItem("bookey-ticket-"+id)??"null");
  }catch{}
  if(!c){setMessage("Open the private manage link from your confirmation to view this booking.");return;}
  setCredential(c);
  bookingAction(c,"ticket",crypto.randomUUID()).then(b=>{if(active){setBooking(b);setMessage("");}}).catch(()=>{if(active)setMessage("This private link is invalid or unavailable. Contact FOUXER for help.");});
  return ()=>{active=false;};
 },[]);
 async function run(work:()=>Promise<void>){
  setBusy(true);setMessage("");
  try{await work();}catch(e){
   const errors:Record<string,string>={slot_conflict:"That time is unavailable. Your original booking is unchanged.",policy_window:"The booking is inside its change deadline. Contact the venue.",unknown_booking:"This private link is invalid.",invalid_transition:"This booking cannot be changed in its current state."};
   setMessage(errors[e instanceof Error?e.message:""]??"The request was not completed. Retry the same action.");
  }finally{setBusy(false);}
 }
 async function change(action:"cancel"|"move",fields:object={}){
  if(!credential)return;
  const storage="bookey-operation-"+credential.id+"-"+action,payload=JSON.stringify(fields);
  let saved:{key:string;payload:string}|null=null;try{saved=JSON.parse(sessionStorage.getItem(storage)??"null");}catch{}
  const key=saved?.payload===payload?saved.key:crypto.randomUUID();
  sessionStorage.setItem(storage,JSON.stringify({key,payload}));
  const result=await bookingAction(credential,action,key,fields);setBooking(result);setMessage(action==="cancel"?"Booking cancelled.":"Booking moved.");
  // Retain the operation key after success, so another submission recovers the same response.
 }
 const canChange=booking&&["held","confirmed"].includes(booking.state)&&!["checked_in","no_show"].includes(booking.desk??"");
 return <><p role="status">{message}</p>{booking&&credential&&<>
  <BookingTicket booking={booking} credential={credential}/>
  {!ticketOnly&&<section><h2>Booking policy</h2><p>Changes and cancellation are available until {booking.noticeMinutes} minutes before the booked start. A move keeps this policy and service fee, and uses the destination venue price.</p>
   <p>Any collected amount stays on the record. Amounts due back after cancellation or a lower-price move require an offline refund review; Bookey does not send refunds.</p>
   {canChange&&<><button disabled={busy} onClick={()=>void run(()=>change("cancel"))}>Cancel booking</button>
    <h2>Reschedule</h2><form onSubmit={e=>{e.preventDefault();void run(async()=>{
     const response=await fetch("/api/availability?"+new URLSearchParams({resource:booking.resource,date}));
     if(!response.ok)throw Error("availability");
     const free:Slot[]=(await response.json()).slots.filter((s:Slot)=>s.occupancy==="free");setSlots(free);setStart(free[0]?.slot_start??"");if(!free.length)setMessage("No available times for this date.");
    });}}><label>New date<input type="date" required value={date} onChange={e=>{setDate(e.target.value);setSlots([]);}}/></label><button disabled={busy}>Find new times</button></form>
    {slots.length>0&&<form onSubmit={e=>{e.preventDefault();void run(()=>change("move",{resource:booking.resource,start,slots:booking.slotCount}));}}>
     <label>New start time<select value={start} onChange={e=>setStart(e.target.value)}>{slots.map(s=><option key={s.slot_start} value={s.slot_start}>{new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Colombo"}).format(new Date(s.slot_start))}</option>)}</select></label>
     <p>The new slot uses the venue’s current price. Your existing recorded payment will be carried over.</p><button disabled={busy}>Move to selected time</button>
    </form>}</>}
  </section>}
 </>}</>;
}
