"use client";
import {useEffect,useRef,useState} from "react";
type Intent={resource:string;start:string;slots:number;phone:string;proof:string;key:string};
import {bookingAction,remember,type Booking} from "@/lib/booking/client";
import {ClosureNotice,type PublicClosure} from "@/components/public-closures";
import {BookingTicket} from "@/components/booking-ticket";
type Hold=Booking & {quote:NonNullable<Booking["quote"]>};
type Claimed={booking:Hold;manageToken:string};
type Slot={slot_start:string;occupancy:string};
const time=(d:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"}).format(new Date(d));
const money=(n:number)=>new Intl.NumberFormat("en-LK",{style:"currency",currency:"LKR"}).format(n/100);
async function claim(intent:Intent,code?:string):Promise<Claimed>{
  const {key,...body}=intent;
  const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key},
    body:JSON.stringify({...body,action:"hold",code})});
  const data=await response.json();
  if(!response.ok && response.status!==410)throw Error(data.error);
  return data;
}
export function GuestHold({resource}:{resource:string}) {
  const resultTitle=useRef<HTMLHeadingElement>(null);
  const storage="bookey-hold-"+resource;
  const [date,setDate]=useState(""),[slots,setSlots]=useState<Slot[]>([]),[start,setStart]=useState("");
  const [searchedDate,setSearchedDate]=useState(""),[closures,setClosures]=useState<PublicClosure[]>([]);
  const [phone,setPhone]=useState(""),[email,setEmail]=useState(""),[proof,setProof]=useState(""),[code,setCode]=useState("");
  const [token,setToken]=useState(""),[pending,setPending]=useState<Intent|null>(null);
  const [hold,setHold]=useState<Hold|null>(null),[left,setLeft]=useState(0),[message,msg]=useState(""),[busy,lock]=useState(false);
  const show=(data:Claimed)=>{const h=data.booking;setToken(data.manageToken??"");if(data.manageToken)remember({id:h.id,token:data.manageToken});setHold(h);setLeft(Math.max(0,Math.ceil((Date.parse(h.expiresAt)-Date.parse(h.serverTime))/1000)));};
  useEffect(()=>{
    let active=true;
    const saved=sessionStorage.getItem(storage);
    if(saved)try{const intent:Intent=JSON.parse(saved);
      claim(intent).then(h=>{if(active)show(h);}).catch(()=>{if(active){setPending(intent);setPhone(intent.phone);setProof(intent.proof);setStart(intent.start);msg("Enter your code to continue the pending verification. Reloading does not use an attempt.");}});
    }catch{sessionStorage.removeItem(storage);}
    return ()=>{active=false;};
  },[storage]);
  useEffect(()=>{
    if(!hold||hold.state!=="held")return;
    const end=performance.now()+Date.parse(hold.expiresAt)-Date.parse(hold.serverTime);
    const tick=()=>setLeft(Math.max(0,Math.ceil((end-performance.now())/1000)));
    const timer=setInterval(tick,500);return ()=>clearInterval(timer);
  },[hold]);
  useEffect(()=>{
    if(!searchedDate||hold)return;
    let active=true,timer:ReturnType<typeof setTimeout>;
    async function refresh(){
      try{const r=await fetch("/api/availability?"+new URLSearchParams({resource,date:searchedDate}),{cache:"no-store"});
        if(!r.ok)throw Error();
        const data=await r.json(),free:Slot[]=data.slots.filter((s:Slot)=>s.occupancy==="free");
        if(active){setSlots(free);setClosures(data.closures??[]);setStart(previous=>free.some(s=>s.slot_start===previous)?previous:"");}
      }catch{if(active)msg("Availability could not refresh. Check again before booking.");}
      if(active)timer=setTimeout(refresh,8000);
    }
    timer=setTimeout(refresh,8000);return ()=>{active=false;clearTimeout(timer);};
  },[searchedDate,resource,hold]);
  const heldId=hold?.id,heldState=hold?.state;
  useEffect(()=>{
    if(!heldId||heldState!=="held"||!token)return;
    let active=true,timer:ReturnType<typeof setTimeout>;const key=crypto.randomUUID();
    async function refresh(){
      try{
        const current=await bookingAction({id:heldId!,token},"ticket",key);
        if(active)setHold(previous=>previous?.id===current.id&&previous.state!==current.state?{...previous,...current,quote:previous.quote}:previous);
      }catch{if(active)msg("Booking status could not refresh. Check again before confirming.");}
      if(active)timer=setTimeout(refresh,8000);
    }
    timer=setTimeout(refresh,8000);return ()=>{active=false;clearTimeout(timer);};
  },[heldId,heldState,token]);
  async function run(work:()=>Promise<void>){
    lock(true);msg("");try{await work();}catch(e){const error=e instanceof Error?e.message:"";
      if(hold?.state==="held"&&token&&["venue_closed","invalid_transition","expired"].includes(error)){
        try{const current=await bookingAction({id:hold.id,token},"ticket",crypto.randomUUID());
          setHold(previous=>previous?.id===current.id&&previous.state!==current.state?{...previous,...current,quote:previous.quote}:previous);
        }catch{}
      }
      const messages:Record<string,string>={invalid_transition:"This hold changed. Check its current status before continuing.",invalid_or_expired_code:"Code invalid or expired. Check your mailbox or request a new code.",
        slot_conflict:"Another guest reserved that slot. Choose another time.",resend_later:"Wait one minute before requesting another code.",
        rate_limit:"Too many attempts. Please try again later.",synthetic_email_required:"Use a synthetic .invalid email address.",
        venue_closed:"The venue closed this interval. Choose another available time.",
        pay_at_venue_disabled:"This venue is not accepting pay-at-venue bookings yet. Choose another venue."};
      msg(messages[error]??"Service unavailable. Please try again.");
    }finally{lock(false);}
  }
  function reset(){sessionStorage.removeItem(storage);setHold(null);setPending(null);setToken("");setProof("");setCode("");setSlots([]);setStart("");setSearchedDate("");setClosures([]);msg("");}
  const ended=!!hold && (hold.state==="expired" || hold.state==="cancelled" || (hold.state==="held"&&left===0));
  useEffect(()=>{if(hold)resultTitle.current?.focus();},[hold,ended]);
  if(hold){
    if(hold.state==="confirmed")return <BookingTicket booking={hold} credential={{id:hold.id,token}}/>;
    if(ended)return <section><h2 tabIndex={-1} ref={resultTitle}>Hold ended</h2><p role="status">{hold.endReason==="venue_closed"?"This hold was cancelled because the venue closed. Reopening does not restore it. Choose a new available slot.":"Choose a new available slot to continue."}</p><button className="button button-primary" onClick={reset}>Choose another slot</button></section>;
    const q=hold.quote;
    return <section className="hold-receipt"><h2 tabIndex={-1} ref={resultTitle}>Your ten-minute hold</h2><p>{new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.start))} · {time(hold.start)}–{time(hold.end)} (Colombo)</p>
      <p>Hold expires {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.expiresAt))} (Colombo).</p>
      <p role="timer">{Math.floor(left/60)}m {left%60}s remaining</p><p className="sr-only" role="status">{Math.ceil(left/60)} minutes remaining</p>
      <h2>{hold.demo?"DEMO quote":"Booking quote"}</h2><p>{hold.demo?"Synthetic amounts in LKR. ":"Amounts in LKR. "}No payment collected.</p><dl>{Object.entries({Base:q.base,Tax:q.tax,"Service fee":q.serviceFee,Total:q.total,"Due now":q.dueNow,"Due at venue":q.dueAtVenue}).map(([label,n])=><div key={label}><dt>{label}</dt><dd>{money(n)}</dd></div>)}</dl><p>Confirm now and pay the total at the venue. No online payment is taken.</p><button className="button button-primary" disabled={busy} onClick={()=>void run(async()=>{const k="bookey-confirm-"+hold.id;let key=sessionStorage.getItem(k);if(!key){key=crypto.randomUUID();sessionStorage.setItem(k,key);}const b=await bookingAction({id:hold.id,token},"confirm",key);setHold({...b,quote:hold.quote});})}>Confirm pay-at-venue booking</button><p role="status">{message}</p></section>;
  }
  return <section className="guest-hold"><p>Choose a date in Sri Lanka time.</p>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await fetch("/api/availability?"+new URLSearchParams({resource,date}));if(!r.ok)throw Error();
      const data=await r.json(),free=data.slots.filter((s:Slot)=>s.occupancy==="free");setSlots(free);setClosures(data.closures??[]);setSearchedDate(date);setStart(free[0]?.slot_start??"");if(!free.length)msg("No available times for this date.");});}}>
      <label>Date<input type="date" required value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setSlots([]);setStart("");setSearchedDate("");setClosures([]);}}/></label>
      <button disabled={busy}>Find available times</button></form>
    <ClosureNotice closures={closures}/>
    {slots.length>0 && <><label>Start time (Colombo)<select aria-label="Start time (Colombo)" value={start} onChange={e=>setStart(e.target.value)}>{!start&&<option value="">Choose an available time</option>}{slots.map(s=><option key={s.slot_start} value={s.slot_start}>{time(s.slot_start)}</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await fetch("/api/guest-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,phone})});
      const data=await r.json();if(!r.ok)throw Error(data.error);setProof(data.proof);setCode("");msg("Check the synthetic mailbox for your six-digit code.");});}}>
      <label>Email<input type="email" required value={email} disabled={busy} onChange={e=>{setEmail(e.target.value);setProof("");}}/></label>
      <label>Phone (+94)<input type="tel" required pattern="[+]94[0-9]{9}" value={phone} disabled={busy} onChange={e=>{setPhone(e.target.value);setProof("");}}/></label>
      <button disabled={busy}>{proof?"Resend code":"Send verification code"}</button></form>
    }
    {proof&&start&&(pending||slots.length>0)&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{const prior=sessionStorage.getItem(storage);
      const prev:Intent|null=prior?JSON.parse(prior):null;
      const intent={key:prev?.proof===proof && prev.start===start?prev.key:crypto.randomUUID(),resource,start,phone,proof,slots:1};
      setPending(intent);
      sessionStorage.setItem(storage,JSON.stringify(intent));show(await claim(intent,code));setCode("");});}}>
      <label>Email code<input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label>
      <button disabled={busy||!start}>Verify and hold slot</button></form>}
    <p role="status">{message}</p></section>;
}

