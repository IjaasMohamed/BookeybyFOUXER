"use client";
import {dateLocale} from "@/i18n/messages";
import {useLanguage,Copy,Feedback,useWords,Clock,Required} from "@/i18n/provider";
import {usePress} from "@/hooks/use-bookey-motion";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {flushSync} from "react-dom";
type Intent={revision?:string;resource:string;start:string;slots:number;durationMinutes?:number;players?:number;addons?:{id:string;quantity:number}[];phone:string;proof:string;key:string;rejected?:boolean;attempt?:string;rejection?:string};
import {bookingAction,remember,money,type Booking} from "@/lib/booking/client";
import {ClosureNotice,type PublicClosure} from "@/components/public-closures";
import {ConfirmBooking} from "@/components/customer-actions";
import {account,AccountError} from "@/lib/customer/client";
import {BookingTicket} from "@/components/booking-ticket";
type Hold=Booking & {quote:NonNullable<Booking["quote"]>};
type Claimed={booking:Hold;manageToken:string};
type Slot={estimate?:{base:string;extras:string;fee:string;total:string;revision:string};slot_start:string;occupancy:string};
const unavailable="This selection is no longer available. No hold was created. Choose another time.";
type Config={policy:{slotMinutes:number;minSlots:number;maxSlots:number;capacity:number;bufferMinutes:number}|null;requestedSlots?:number;requiresPlayers?:boolean;
 addons:{id:string;name:string;unitMinor:number;basis:"booking"|"player";maxQuantity:number}[]};
function availabilityQuery(resource:string,date:string,duration:number|null,party:string,extras:{id:string;quantity:number}[]){
 const params=new URLSearchParams({resource,date,configured:"1"});
 if(duration!==null)params.set("duration",String(duration));
 if(party)params.set("players",party);
 if(extras.length)params.set("addons",JSON.stringify(extras));
 return params;
}
const calendarDate=(d:string)=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(d));return ["year","month","day"].map(kind=>parts.find(p=>p.type===kind)!.value).join("-");};
const time=(d:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"}).format(new Date(d));
class ClaimError extends Error {constructor(message:string,readonly status:number){super(message);}}
async function claim(intent:Intent,code?:string,details?:{name:string;requests:string;teams?:number;revision?:string}):Promise<Claimed>{
  const {key,resource,start,slots,phone,proof,players,addons,durationMinutes}=intent;
  const body={resource,start,slots,phone,proof,players,addons,durationMinutes};
  const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key},
    body:JSON.stringify({...body,action:"hold",code,details})});
  const data=await response.json();
  if(!response.ok && !(response.status===410&&data.booking))throw new ClaimError(data.error,response.status);
  return data;
}
export type InitialAvailability=Config&{slots:Slot[]};
type GuestProps={snapshot:InitialAvailability|null;selection:{day:string;at:string;players:string;teams:string;slots:number|null;minutes:string};resource:string;rebook?:boolean;accountEnabled?:boolean};
export function GuestHold(props:GuestProps){
  const [generation,advance]=useState(0);
  return <ReservationForm key={generation} {...props} invalidate={()=>advance(value=>value+1)}/>;
}

function ReservationForm({selection,snapshot,resource,rebook=false,accountEnabled=false,invalidate}:GuestProps&{invalidate:()=>void}) {
  const resultTitle=useRef<HTMLHeadingElement>(null),intentRef=useRef<Intent|null>(null);
  const storage=(rebook?"bookey-rebook-":"bookey-hold-")+resource;
  const visible=snapshot?.policy&&selection.slots&&snapshot.policy.slotMinutes*selection.slots===+selection.minutes?snapshot:null;
  const ready=visible?.slots.filter(s=>s.occupancy==="free")??[];
  const exact=ready.find(s=>time(s.slot_start)===selection.at)?.slot_start??"";
  const initial=useRef(exact?{...selection,at:""}:selection);
  const [name,setName]=useState(""),[requests,setRequests]=useState(""),[teams,setTeams]=useState(selection.teams);
  const [date,setDate]=useState(selection.day),[slots,setSlots]=useState<Slot[]>(ready),[start,setStart]=useState(exact);
  const [duration,setDuration]=useState<number|null>(selection.slots),[party,setParty]=useState(selection.players),[extras,setExtras]=useState<{id:string;quantity:number}[]>([]);
  const [config,setConfig]=useState<Config|null>(visible),configRef=useRef<Config|null>(visible);
  const [searchedDate,setSearchedDate]=useState(selection.day),[closures,setClosures]=useState<PublicClosure[]>([]);
  const [phone,setPhone]=useState(""),[email,setEmail]=useState(""),[proof,setProof]=useState(""),[code,setCode]=useState("");
  const [token,setToken]=useState(""),[pending,setPending]=useState<Intent|null>(null);
  const tr=useWords();
  const format=dateLocale(useLanguage().locale);
  const findFeedback=usePress<HTMLButtonElement>();
  const [recovering,setRecovering]=useState(true);
  const [hold,setHold]=useState<Hold|null>(null),[left,setLeft]=useState(0),[message,msg]=useState(""),[sending,lock]=useState(false);
  const [offline,setOffline]=useState(false),[connection,reconnect]=useState(0);
  const busy=sending||offline;
  useLayoutEffect(()=>{
    // Drop the entire draft before the next paint. An issued guest hold displays
    // no contact data and ConfirmBooking separately rechecks the account choice.
    const change=()=>{
      if(hold?.state!=="held"||sending)flushSync(invalidate);
    };
    window.addEventListener("bookey-customer-changed",change);
    return ()=>window.removeEventListener("bookey-customer-changed",change);
  },[hold?.state,sending,invalidate]);
  useEffect(()=>{
    const disconnect=()=>{setOffline(true);setSlots([]);};
    const connect=()=>{setOffline(false);reconnect(n=>n+1);};
    if(!navigator.onLine)disconnect();
    window.addEventListener("offline",disconnect);
    window.addEventListener("online",connect);
    return ()=>{window.removeEventListener("offline",disconnect);window.removeEventListener("online",connect);};
  },[]);
  const valid=useRef(true);
  useLayoutEffect(()=>{
    valid.current=true;
    return ()=>{valid.current=false;intentRef.current=null;};
  },[]);
  const show=(data:Claimed)=>{
    if(!valid.current)return;
    setName("");setRequests("");setTeams("");setPhone("");setEmail("");setCode("");setProof("");setPending(null);
    const h=data.booking;setToken(data.manageToken??"");if(data.manageToken)remember({id:h.id,token:data.manageToken});setHold(h);setLeft(Math.max(0,Math.ceil((Date.parse(h.expiresAt)-Date.parse(h.serverTime))/1000)));};
  useEffect(()=>{
    let active=true;
    async function restore(){
      const saved=sessionStorage.getItem(storage);
      if(!saved)return null;
      let intent:Intent;
      try{intent=JSON.parse(saved);if(intent.resource!==resource)throw Error();}
      catch{sessionStorage.removeItem(storage);return null;}
      intentRef.current=intent;
      try{return {intent,result:await claim(intent)};}catch{return {intent,result:null};}
    }
    void restore().then(saved=>{
      if(!active)return;
      if(saved?.result)show(saved.result);
      else if(saved){setPending(saved.intent);setPhone(saved.intent.phone);setProof(saved.intent.proof);
        setDuration(saved.intent.slots);setParty(saved.intent.players===undefined?"":String(saved.intent.players));setExtras(saved.intent.addons??[]);
        const day=calendarDate(saved.intent.start);setDate(day);setSearchedDate(day);
        msg(saved.intent.rejected&&saved.intent.rejection==="unavailable"?unavailable:
          "Enter your code to continue the pending verification. Reloading does not use an attempt.");}
      setRecovering(false);
    }).catch(()=>{if(active){msg("The pending request could not be restored. Please reload to check it.");setRecovering(false);}});
    return ()=>{active=false;};
  },[storage,resource]);
  useEffect(()=>{
    if(!hold||hold.state!=="held")return;
    const end=performance.now()+Date.parse(hold.expiresAt)-Date.parse(hold.serverTime);
    const tick=()=>setLeft(Math.max(0,Math.ceil((end-performance.now())/1000)));
    const timer=setInterval(tick,500);return ()=>clearInterval(timer);
  },[hold]);
  useEffect(()=>{
    if(!searchedDate||hold||offline||recovering)return;
    let active=true,timer:ReturnType<typeof setTimeout>;
    const params=pending
      ?availabilityQuery(pending.resource,calendarDate(pending.start),pending.slots,pending.players===undefined?"":String(pending.players),pending.addons??[])
      :availabilityQuery(resource,searchedDate,duration,party,extras);
    const current=()=>active&&(intentRef.current?.key??null)===(pending?.key??null);
    async function refresh(){
      try{
        const r=await fetch("/api/availability?"+params,{cache:"no-store"});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(!current())return;
        setClosures(data.closures??[]);
        // Pending requests keep their original selection even when their own hold occupies it.
        if(pending)return;
        const free:Slot[]=data.slots.filter((s:Slot)=>s.occupancy==="free");
        const next:Config|null=data.policy?data:null,changed=!!next?.policy&&!!configRef.current?.policy&&next.policy.slotMinutes!==configRef.current.policy.slotMinutes;
        const retained=next?extras.filter(selected=>next.addons.some(item=>item.id===selected.id&&selected.quantity<=item.maxQuantity)):extras;
        const removed=retained.length!==extras.length;
        const badDuration=!!next?.policy&&duration!==null&&(duration<next.policy.minSlots||duration>next.policy.maxSlots);
        const badParty=!!next?.policy&&!!party&&Number(party)>next.policy.capacity;
        configRef.current=next;setConfig(next);
        if(removed)setExtras(retained);
        if(badDuration)setDuration(next!.policy!.minSlots);
        if(badParty)setParty("");
        setSlots(removed||badDuration||badParty?[]:free);
        const requested=initial.current;
        if(requested.at&&requested.day===searchedDate){
          initial.current={...requested,at:""};
          const exact=free.find(s=>time(s.slot_start)===requested.at);
          if(exact&&next?.policy&&duration&&duration*next.policy.slotMinutes===+requested.minutes&&!badParty&&!badDuration)setStart(exact.slot_start);
          else msg(unavailable);
        }else setStart(previous=>!changed&&!removed&&!badDuration&&!badParty&&free.some(s=>s.slot_start===previous)?previous:"");
        if(removed)msg("A selected add-on is no longer available. It was removed. Review the details and choose a new time.");
        else if(changed||badDuration||badParty)msg("The venue changed its booking settings. Review duration and players, then choose a new time.");
      }catch{if(current()&&!pending){setSlots([]);msg("Availability could not refresh. Check again before booking.");}}
      finally{if(active)timer=setTimeout(refresh,8000);}
    }
    void refresh();return ()=>{active=false;clearTimeout(timer);};
  },[searchedDate,resource,hold,pending,duration,party,extras,offline,connection,recovering]);
  const heldId=hold?.id,heldState=hold?.state;
  useEffect(()=>{
    if(!heldId||heldState!=="held"||!token||offline)return;
    let active=true,timer:ReturnType<typeof setTimeout>;const key=crypto.randomUUID();
    async function refresh(){
      try{
        const current=await bookingAction({id:heldId!,token},"ticket",key);
        if(active)setHold(previous=>previous?.id===current.id&&previous.state!==current.state?{...previous,...current,quote:previous.quote}:previous);
      }catch{if(active)msg("Booking status could not refresh. Check again before confirming.");}
      if(active)timer=setTimeout(refresh,8000);
    }
    if(connection)void refresh();else timer=setTimeout(refresh,8000);
    return ()=>{active=false;clearTimeout(timer);};
  },[heldId,heldState,token,offline,connection]);
  async function run(work:()=>Promise<void>){
    if(!navigator.onLine)return;
    lock(true);msg("");try{await work();}catch(e){const error=e instanceof Error?e.message:"";
      // Only this explicit conflict guarantees neither confirmation nor claim committed.
      if(error==="terms_changed")throw e;
      if(e instanceof AccountError){
        if(e.denied)throw e;
        msg("Confirmation could not be verified. Check your ticket or retry the same choice.");return;
      }
      if(hold?.state==="held"&&token&&["venue_closed","invalid_transition","expired"].includes(error)){
        try{const current=await bookingAction({id:hold.id,token},"ticket",crypto.randomUUID());
          setHold(previous=>previous?.id===current.id&&previous.state!==current.state?{...previous,...current,quote:previous.quote}:previous);
        }catch{}
      }
      const messages:Record<string,string>={invalid_transition:"This hold changed. Check its current status before continuing.",invalid_or_expired_code:"Code invalid or expired. Check your email and retry. If this attempt was rejected, you can request a new code.",
        configuration_changed:"The venue changed its booking times. Check your pending reservation before choosing another time.",duration_required:"Choose a duration before creating a new reservation.",slot_conflict:"Another guest reserved that slot. Choose another time.",resend_later:"Wait one minute before requesting another code.",
        rate_limit:"Too many attempts. Please try again later.",synthetic_email_required:"Email verification is unavailable for this address. Check the address or try again later.",
        venue_closed:"The venue closed this interval. Choose another available time.",
        pay_at_venue_disabled:"This venue is not accepting pay-at-venue bookings yet. Choose another venue."};
      msg(messages[error]??"Service unavailable. Please try again.");
    }finally{lock(false);}
  }
  function reset(){intentRef.current=null;sessionStorage.removeItem(storage);setHold(null);setPending(null);setToken("");setProof("");setCode("");setSlots([]);setStart("");setSearchedDate("");setClosures([]);setExtras([]);setDuration(null);setParty("");setConfig(null);configRef.current=null;msg("");}
  const ended=!!hold && (hold.state==="expired" || hold.state==="cancelled" || (hold.state==="held"&&left===0));
  useEffect(()=>{
    if(rebook&&hold?.state==="confirmed"&&intentRef.current?.attempt===JSON.parse(sessionStorage.getItem(storage)??"null")?.attempt)
      sessionStorage.removeItem(storage);
  },[hold,rebook,storage]);
  useEffect(()=>{if(hold)resultTitle.current?.focus();},[hold,ended]);
  if(hold){
    if(hold.state==="confirmed")return <BookingTicket booking={hold} credential={{id:hold.id,token}}/>;
    if(ended)return <section><h2 tabIndex={-1} ref={resultTitle}><Required en={"Hold ended"}/></h2><p role="status">{tr(hold.endReason==="venue_closed"?"This hold was cancelled because the venue closed. Reopening does not restore it. Choose a new available slot.":"Choose a new available slot to continue.")}</p><button className="button button-primary" onClick={reset}><Required en={"Choose another slot"}/></button></section>;
    const q=hold.quote;
    return <section className="hold-receipt"><h2 tabIndex={-1} ref={resultTitle}><Required en={"Your ten-minute hold"}/></h2><p>{new Intl.DateTimeFormat(format,{dateStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.start))} · {time(hold.start)}–{time(hold.end)} (Colombo)</p>
      <p><Required en={"Hold expires"}/> {new Intl.DateTimeFormat(format,{dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(hold.expiresAt))} (Colombo).</p>
      <p role="timer"><Clock seconds={left}/></p><p className="sr-only" role="status">{Math.ceil(left/60)} <Required en={"minutes remaining"}/></p>
      <p>{hold.resourceName} · {hold.durationMinutes} min · {hold.players??1} {tr("players")}</p>
      <h2>{tr(hold.demo?"DEMO quote":"Booking quote")}</h2><p>{tr(hold.demo?"Synthetic amounts in LKR. ":"Amounts in LKR. ")}<Required en={"No payment collected."}/></p><dl>{Object.entries({"Base":q.base,"Add-ons":q.addons??0,...(q.tax?{"Tax":q.tax}:{}),"Service fee":q.serviceFee,Total:q.total,"Due now":q.dueNow,"Due at venue":q.dueAtVenue}).map(([label,n])=><div key={label} className={label==="Total"?"quote-total":undefined}><dt>{tr(label)}</dt><dd>{money(n)}</dd></div>)}</dl><p><Required en={"Confirm now and pay the total at the venue. No online payment is taken."}/></p>
      <p>{tr("Cancellation deadline (minutes before play)")} · {hold.noticeMinutes}. {tr("Cancel by the deadline and owe nothing. Any amount collected is due back from the venue, including the service fee. Bookey does not send the refund.")}</p>
      <ConfirmBooking enabled={accountEnabled} busy={busy} confirm={(saveScope,termsVersion)=>run(async()=>{
        const k="bookey-confirm-"+hold.id;
        let key=sessionStorage.getItem(k);
        if(!key){key=crypto.randomUUID();sessionStorage.setItem(k,key);}
        const b=saveScope?await account<Booking>("confirmSave",saveScope,{id:hold.id,operation:key,termsVersion},token)
          :await bookingAction({id:hold.id,token},"confirm",key,{termsVersion});
        setHold({...b,quote:hold.quote});
      })}/>
      <p role="status"><Feedback text={message}/></p></section>;
  }
  const estimate=slots.find(s=>s.slot_start===start)?.estimate;
  const selected=!offline&&!!start&&slots.some(s=>s.slot_start===start)&&(!config?.requiresPlayers||!!party);
  const frozen=busy||recovering||!!pending;
  const playerHint=searchedDate&&!pending&&config?.requiresPlayers&&!party
    ?"Enter the number of players to see available times and per-player pricing.":"";
  async function verify(){
    const previous=intentRef.current;
    if(!previous&&(!selected||!proof||recovering)){msg("Choose an available time before verifying.");return;}
    const hadUnknown=!!previous&&previous.rejected!==true;
    if(!previous&&selection.at&&!name.trim()){msg("Enter your name.");return;}
    if(+teams>Number(party||1)){msg("Teams cannot exceed players.");return;}
    const intent:Intent=previous??{revision:estimate?.revision,key:crypto.randomUUID(),resource,start,phone,proof,slots:duration??1,durationMinutes:config?.policy?(duration??1)*config.policy.slotMinutes:undefined,players:party?Number(party):undefined,addons:extras};
    const submitted={...intent,rejected:false,rejection:undefined,attempt:crypto.randomUUID()};
    intentRef.current=submitted;setPending(submitted);
    sessionStorage.setItem(storage,JSON.stringify(submitted));
    const current=()=>valid.current&&intentRef.current?.attempt===submitted.attempt&&JSON.parse(sessionStorage.getItem(storage)??"null")?.attempt===submitted.attempt;
    try{const result=await claim(submitted,code,{name,requests,teams:teams?Number(teams):undefined,revision:submitted.revision});if(current()){show(result);setCode("");}}
    catch(error){
      // A negative recovery lookup is never proof that an earlier in-flight write stopped.
      // Only this completed, explicitly rejected attempt can permit reissue, and only when no older outcome was unknown.
      if(current()&&!hadUnknown&&error instanceof ClaimError&&error.message==="quote_changed"){
        intentRef.current=null;sessionStorage.removeItem(storage);setPending(null);setSlots([]);setCode("");
        msg("Price changed. Review the refreshed quote and enter the code again.");reconnect(n=>n+1);return;
      }
      const terminal=error instanceof ClaimError&&(
        (error.status===403&&error.message==="invalid_or_expired_code")||
        (error.status===404&&error.message==="unavailable")||
        (error.status===409&&["slot_conflict","venue_closed","configuration_changed"].includes(error.message))||
        (error.status===422&&["not_bookable","outside_hours","minimum_duration","missing_price","pay_at_venue_disabled","capacity_exceeded","party_required","addon_unavailable","quote_overflow","duration_required"].includes(error.message)));
      if(current()&&!hadUnknown&&terminal&&error instanceof ClaimError){
        const rejected={...submitted,rejected:true,rejection:error.message};intentRef.current=rejected;setPending(rejected);
        sessionStorage.setItem(storage,JSON.stringify(rejected));
        if(error.message==="unavailable"){msg(unavailable);return;}
      }
      throw error;
    }
  }
  return <section className="guest-hold">{rebook&&<p><Copy en={"New booking · Choose a fresh time to see today’s price. Previous payments stay on your original ticket."}/></p>}<p role={recovering?"status":undefined}>{tr(recovering?"Checking for a pending reservation…":"Choose a date in Sri Lanka time.")}</p>
    <form onSubmit={e=>{e.preventDefault();if(intentRef.current||recovering)return;void run(async()=>{
      const r=await fetch("/api/availability?"+availabilityQuery(resource,date,duration,party,extras));if(!r.ok)throw Error();
      const data=await r.json(),free=data.slots.filter((s:Slot)=>s.occupancy==="free");
      setSlots(free);configRef.current=data.policy?data:null;setConfig(configRef.current);setDuration(current=>current??data.requestedSlots??1);setClosures(data.closures??[]);setSearchedDate(date);setStart("");
      if(!free.length&&!(data.requiresPlayers&&!party))msg("No available times for this date.");
    });}}>
      <label><Required en={"Date"}/><input type="date" required value={date} disabled={frozen} onChange={e=>{
        initial.current={...selection,at:""};setDate(e.target.value);setSlots([]);setStart("");setSearchedDate("");setClosures([]);setCode("");
      }}/></label>
      <button {...findFeedback} disabled={frozen}><Required en={"Find available times"}/></button>
    </form>
    <ClosureNotice closures={closures}/>
    {config?.policy&&!pending&&<fieldset disabled={frozen} className="booking-options"><legend><Required en={"Reservation details"}/></legend>
      <label><Required en={"Duration"}/><select aria-label={tr("Duration")} value={duration??config.requestedSlots??config.policy.minSlots} onChange={e=>{if(start)msg("Duration changed. Choose a new time.");setDuration(Number(e.target.value));setStart("");setSlots([]);setCode("");}}>
        {Array.from({length:config.policy.maxSlots-config.policy.minSlots+1},(_,i)=>i+config.policy!.minSlots).map(n=><option key={n} value={n}>{n*config.policy!.slotMinutes} minutes ({n} {n===1?"slot":"slots"})</option>)}
      </select></label>
      <label><Required en={"Players"}/>{config.requiresPlayers?" (required for per-player hourly pricing)":" (optional for unit pricing)"}
        <input aria-label={tr("Players")} type="number" min="1" max={config.policy.capacity} required={config.requiresPlayers} value={party}
         onChange={e=>{if(start)msg("Party changed. Choose a new time.");setParty(e.target.value);if(+teams>Number(e.target.value||1))setTeams("");setStart("");setSlots([]);setCode("");}}/></label>
      <p><Copy en={"Exclusive reservation · maximum"}/> {config.policy.capacity} <Copy en={"players. Availability checks the complete duration and"}/> {config.policy.bufferMinutes}-minute buffer.</p>
      {config.addons.length>0&&<><h3><Required en={"Optional add-ons"}/></h3>{config.addons.map(item=><label key={item.id}>{item.name} · {money(item.unitMinor)} {item.basis==="player"?"per player":"per booking"}
       <input aria-label={item.name+" quantity"} type="number" min="0" max={item.maxQuantity} value={extras.find(x=>x.id===item.id)?.quantity??0}
        onChange={e=>{const quantity=Number(e.target.value);setExtras(values=>[...values.filter(x=>x.id!==item.id),...(quantity>0?[{id:item.id,quantity}]:[])]);setStart("");setSlots([]);setCode("");}}/></label>)}</>}
    </fieldset>}
    {!offline&&slots.length>0&&!pending&&<label><Required en={"Start time (Colombo)"}/>
      <select aria-label={tr("Start time (Colombo)")} value={start} disabled={frozen} onChange={e=>{setStart(e.target.value);setCode("");}}>
        <option value="">{tr("Choose an available time")}</option>
        {slots.map(s=><option key={s.slot_start} value={s.slot_start}>{time(s.slot_start)}</option>)}
      </select>
    </label>}
    {selected&&estimate&&!pending&&<p className="estimate" aria-live="polite">{tr("Base price")} {money(estimate.base)} + {tr("Add-ons")} {money(estimate.extras)} + {tr("Service fee")} {money(estimate.fee)} · <strong>{tr("Total")} {money(estimate.total)}</strong></p>}
    {selected&&!pending&&!recovering&&<form onSubmit={e=>{
      e.preventDefault();if(intentRef.current||!selected||recovering)return;
      void run(async()=>{const r=await fetch("/api/guest-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,phone})});
        const data=await r.json();if(!valid.current)return;if(!r.ok)throw Error(data.error);setProof(data.proof);setCode("");msg("Check your email for your six-digit code.");
      });
    }}>
      <label>{tr("Guest name")}<input required={!!selection.at} data-sensitive maxLength={120} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
      <label>{tr("Teams")}<input type="number" min={1} max={Number(party||1)} value={teams} disabled={busy} onChange={e=>setTeams(e.target.value)}/></label>
      <label>{tr("Special requests")}<textarea data-sensitive maxLength={1000} value={requests} disabled={busy} onChange={e=>setRequests(e.target.value)}/></label>
      <p>{tr("The code verifies your email only. Your name and phone are supplied to the venue.")}</p>
      <label><Required en={"Email"}/><input type="email" required value={email} disabled={busy} onChange={e=>{setEmail(e.target.value);setProof("");}}/></label>
      <label><Required en={"Phone (+94)"}/><input type="tel" required pattern="[+]94[0-9]{9}" value={phone} disabled={busy} onChange={e=>{setPhone(e.target.value);setProof("");}}/></label>
      <button disabled={busy}>{tr(proof?"Resend code":"Send verification code")}</button>
    </form>}
    {pending&&<p><Required en={"Pending reservation:"}/> {new Intl.DateTimeFormat(format,{dateStyle:"medium",timeZone:"Asia/Colombo"}).format(new Date(pending.start))} · {time(pending.start)} (Colombo), {pending.durationMinutes?pending.durationMinutes+" minutes":"your original time request"}{pending.players?", "+pending.players+" players":""}.
      {tr(pending.rejected?" That reservation attempt was rejected. Retry or choose a new time below.":" Its result is not yet known. Retry this original request; availability changes do not replace it.")}</p>}
    {!recovering&&(pending||(proof&&selected))&&<form onSubmit={e=>{e.preventDefault();void run(verify);}}>
      <label><Required en={"Email code"}/><input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} disabled={busy} onChange={e=>setCode(e.target.value)}/></label>
      <button disabled={busy||(!pending&&!selected)}><Required en={"Verify and hold slot"}/></button>
    </form>}
    {pending?.rejected&&<button disabled={busy||recovering} onClick={()=>{
      const rejected=intentRef.current;if(!rejected?.rejected)return;
      reset();if(rejected.rejection!=="invalid_or_expired_code"){setProof(rejected.proof);setPhone(rejected.phone);}
    }}>{tr(pending.rejection==="invalid_or_expired_code"?"Choose a time and request a new code":"Choose another time")}</button>}
    <p role="status"><Feedback text={message||playerHint}/></p>
  </section>;
}
