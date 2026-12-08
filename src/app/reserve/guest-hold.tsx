"use client";
import {useEffect,useRef,useState} from "react";
type Intent={resource:string;start:string;slots:number;phone:string;proof:string;key:string};
type Hold={start:string;end:string;state:string;expiresAt:string;serverTime:string;quote:{base:number;tax:number;serviceFee:number;total:number;dueNow:number;dueAtVenue:number}};
type Slot={slot_start:string;occupancy:string};
const time=(d:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"}).format(new Date(d));
const money=(n:number)=>new Intl.NumberFormat("en-LK",{style:"currency",currency:"LKR"}).format(n/100);
async function claim(intent:Intent,code?:string):Promise<Hold>{
  const {key,...body}=intent;
  const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key},
    body:JSON.stringify({...body,action:"hold",code})});
  const data=await response.json();
  if(!response.ok && response.status!==410)throw Error(data.error);
  return data.booking;
}
export function GuestHold({resource}:{resource:string}) {
  const resultTitle=useRef<HTMLHeadingElement>(null);
  const storage="bookey-hold-"+resource;
  const [date,setDate]=useState(""),[slots,setSlots]=useState<Slot[]>([]),[start,setStart]=useState("");
  const [phone,setPhone]=useState(""),[email,setEmail]=useState(""),[proof,setProof]=useState(""),[code,setCode]=useState("");
  const [hold,setHold]=useState<Hold|null>(null),[left,setLeft]=useState(0),[message,msg]=useState(""),[busy,lock]=useState(false);
  const show=(h:Hold)=>{setHold(h);setLeft(Math.max(0,Math.ceil((Date.parse(h.expiresAt)-Date.parse(h.serverTime))/1000)));};
  useEffect(()=>{
    let active=true;
    const saved=sessionStorage.getItem(storage);
    if(saved) claim(JSON.parse(saved)).then(h=>{if(active)show(h);}).catch(()=>{if(active)msg("Could not restore the hold. Retry or select a slot.");});
    return ()=>{active=false;};
  },[storage]);
  useEffect(()=>{
    if(!hold)return;
    const end=performance.now()+Date.parse(hold.expiresAt)-Date.parse(hold.serverTime);
    const tick=()=>setLeft(Math.max(0,Math.ceil((end-performance.now())/1000)));
    const timer=setInterval(tick,500);return ()=>clearInterval(timer);
  },[hold]);
  async function run(work:()=>Promise<void>){
    lock(true);msg("");try{await work();}catch(e){const error=e instanceof Error?e.message:"";
      const messages:Record<string,string>={invalid_or_expired_code:"Code invalid or expired. Check your mailbox or request a new code.",
        slot_conflict:"Another guest reserved that slot. Choose another time.",resend_later:"Wait one minute before requesting another code.",
        rate_limit:"Too many attempts. Please try again later.",synthetic_email_required:"Use a synthetic .invalid email address."};
      msg(messages[error]??"Service unavailable. Please try again.");
    }finally{lock(false);}
  }
  function reset(){sessionStorage.removeItem(storage);setHold(null);setProof("");setCode("");setSlots([]);setStart("");msg("");}
  const ended=!!hold && (left===0 || hold.state!=="held");
  useEffect(()=>{if(hold)resultTitle.current?.focus();},[hold,ended]);
  if(hold){
    if(ended)return <section><h2 tabIndex={-1} ref={resultTitle}>Hold ended</h2><p role="status">Choose a new available slot to continue.</p><button className="button button-primary" onClick={reset}>Choose another slot</button></section>;
    const q=hold.quote;
    return <section className="hold-receipt"><h2 tabIndex={-1} ref={resultTitle}>Your ten-minute hold</h2><p>{new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.start))} · {time(hold.start)}–{time(hold.end)} (Colombo)</p>
      <p>Hold expires {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.expiresAt))} (Colombo).</p>
      <p role="timer">{Math.floor(left/60)}m {left%60}s remaining</p><p className="sr-only" role="status">{Math.ceil(left/60)} minutes remaining</p>
      <h2>DEMO quote</h2><p>Synthetic amounts in LKR. No payment collected.</p><dl>{Object.entries({Base:q.base,Tax:q.tax,"Service fee":q.serviceFee,Total:q.total,"Due now":q.dueNow,"Due at venue":q.dueAtVenue}).map(([label,n])=><div key={label}><dt>{label}</dt><dd>{money(n)}</dd></div>)}</dl></section>;
  }
  return <section className="guest-hold"><p>Choose a date in Sri Lanka time.</p>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await fetch("/api/availability?"+new URLSearchParams({resource,date}));if(!r.ok)throw Error();
      const free=(await r.json()).slots.filter((s:Slot)=>s.occupancy==="free");setSlots(free);setStart(free[0]?.slot_start??"");if(!free.length)msg("No available times for this date.");});}}>
      <label>Date<input type="date" required value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setSlots([]);setStart("");}}/></label>
      <button disabled={busy}>Find available times</button></form>
    {slots.length>0 && <><label>Start time (Colombo)<select aria-label="Start time (Colombo)" value={start} onChange={e=>setStart(e.target.value)}>{slots.map(s=><option key={s.slot_start} value={s.slot_start}>{time(s.slot_start)}</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await fetch("/api/guest-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,phone})});
      const data=await r.json();if(!r.ok)throw Error(data.error);setProof(data.proof);setCode("");msg("Check the synthetic mailbox for your six-digit code.");});}}>
      <label>Email<input type="email" required value={email} disabled={busy} onChange={e=>{setEmail(e.target.value);setProof("");}}/></label>
      <label>Phone (+94)<input type="tel" required pattern="[+]94[0-9]{9}" value={phone} disabled={busy} onChange={e=>{setPhone(e.target.value);setProof("");}}/></label>
      <button disabled={busy}>{proof?"Resend code":"Send verification code"}</button></form>
    {proof&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{const prior=sessionStorage.getItem(storage);
      const prev:Intent|null=prior?JSON.parse(prior):null;
      const intent={key:prev?.proof===proof && prev.start===start?prev.key:crypto.randomUUID(),resource,start,phone,proof,slots:1};
      sessionStorage.setItem(storage,JSON.stringify(intent));show(await claim(intent,code));setCode("");});}}>
      <label>Email code<input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label>
      <button disabled={busy}>Verify and hold slot</button></form>}</>}
    <p role="status">{message}</p></section>;
}
