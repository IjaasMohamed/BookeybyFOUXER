"use client";
import {Transfer} from "@/components/transfers";
import {useCallback,useEffect,useRef,useState} from "react";
import {localDate,account} from "@/lib/customer/client";
import {money,type Booking} from "@/lib/booking/client";
import {TicketQr} from "@/components/ticket-qr";
import {ConfirmBooking} from "@/components/customer-actions";
import {usePublicAccount} from "@/components/public-account";
import {Form,Field} from "@/components/portal/forms";
import {BrandLogo} from "@/components/brand";
import {CompanyLinks} from "@/components/public-shell";

type Initial={units:string[];start:string;slots:number;minutes:number;players:number;teams?:string};
export type Addon={id:string;name:string;maxQuantity:number;unitMinor:number;basis:string};
type Intent=Omit<Initial,"teams">&{people:number;weeks:number;addons:{id:string;quantity:number}[];voucher?:string};
type Quote={name:string;total:number;pay:boolean;conflict:boolean;revision:string;offer?:{discount:number;version:number};
 lines:{week:number;unit:string;start:string;free:boolean;notice:number;feeMinor:number;totalMinor:number;baseMinor:string;addonsMinor:string;policy:{bufferMinutes:number}}[]};
type Share={seat:number;requested:number;received:number;invited:boolean};
type Ticket={id:string;state:string;snapshot:Quote;expires:string;now:string;items:(Booking&{week:number})[];shares:Share[]};
type Reply<T>={result:T;token?:string;invite?:string;link?:string};
type Change={revision:string;changes:{booking:string;week:number;from:string;to?:string;before:Booking["payment"];quote?:{totalMinor:string;refundDueMinor:string}}[]};
type Alert={id:string;state:string;expires:string;selection:Intent;event?:string};
type Key={id:string;token:string};
const operation=()=>crypto.randomUUID();
async function request<T>(data:object,token?:string):Promise<Reply<T>>{
 const r=await fetch("/api/plans",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(data)});
 const value=await r.json();
 if(!r.ok)throw Error(value.error==="unavailable"?"Selection or voucher unavailable. Check the dates and try again.":value.error??"Request interrupted");
 return value;
}
function Split({row}:{row:Share}){
 return <p>Share {row.seat} · requested {money(row.requested)} · recorded {money(row.received)} · {row.received>row.requested?"Above share":"Outstanding"} {money(Math.abs(row.requested-row.received))}</p>;
}
function Participant({invite}:{invite:string}){
 const identity=usePublicAccount();
 const [share,set]=useState<{venue:string;start:string;share:Share}>(),[error,fail]=useState("");
 if(!identity?.scope)return <p><a href="/account" target="_blank" rel="noreferrer">Sign in using the invited email</a>, then return here.</p>;
 return <section><button onClick={async()=>{
  if(!identity.current())return;
  try{const value=await account<NonNullable<typeof share>>("participate",identity.scope,{invite});
   if(identity.current()){set(value);fail("");}}
  catch{set(undefined);fail("Invitation unavailable.");}
 }}>Check my invitation</button>
 {share&&<><h2>{share.venue}</h2><p>{localDate(share.start)} Colombo</p><Split row={share.share}/></>}
 <p role="status">{error}</p></section>;
}
function Prices({q}:{q:Quote}){
 return <section><h2>{q.name}</h2>
 <p>All or nothing. Times in Colombo. One service fee and one set of add-ons per week on the first selected unit. Players apply per unit.</p>
 {q.lines.map((l,i)=><article key={i}><h3>Week {l.week} · {l.unit}</h3><p>{localDate(l.start)} · {l.free?"Available at quote":"Conflict"}</p>
 {l.policy&&<p>Base {money(l.baseMinor)} + add-ons {money(l.addonsMinor)} + fee {money(l.feeMinor)} · net {money(l.totalMinor)}.
 Change deadline {l.notice} min before play · buffer {l.policy.bufferMinutes} min.</p>}</article>)}
 {q.offer&&<p>Venue discount {money(q.offer.discount)} · offer version {q.offer.version}</p>}
 {!q.conflict&&<strong>Due at venue {money(q.total)} · nothing collected online</strong>}
 {!q.pay&&<p>Pay at venue unavailable.</p>}</section>;
}
function Countdown({ticket}:{ticket:Ticket}){
 const [seconds,set]=useState(()=>Math.ceil((Date.parse(ticket.expires)-Date.parse(ticket.now))/1000));
 useEffect(()=>{
  const end=performance.now()+Date.parse(ticket.expires)-Date.parse(ticket.now);
  const interval=setInterval(()=>set(Math.max(0,Math.ceil((end-performance.now())/1000))),500);
  return ()=>clearInterval(interval);
 },[ticket]);
 return <p role="timer">{seconds>0?"Time left "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):"Hold expired. Refresh before continuing."}</p>;
}

export function Plan({initial,options}:{initial?:Initial;options:Addon[]}){
 const identity=usePublicAccount();
 const [message,fail]=useState(""),[busy,lock]=useState(false),[ready,show]=useState(false);
 const [participant,join]=useState(""),[invite,link]=useState(""),[alert,setAlert]=useState(""),[wait,setWait]=useState<Alert>();
 const [selection,select]=useState<Intent>(),[quote,price]=useState<Quote>(),[ticket,display]=useState<Ticket>(),[change,review]=useState<Change>();
 const [accessToken,setAccessToken]=useState("");
 const [phone,number]=useState(""),[proof,verify]=useState("");
 const [pending,retry]=useState<{op:string;proof:string}>();
 const valid=useRef(true),key=useRef<Key|undefined>(undefined),intent=useRef<object|undefined>(undefined);
 const storage="bookey-hold-plan-"+(initial?.units.join(",")??"private");
 const remember=useCallback((r:Reply<Ticket|Alert>,waiting=false)=>{
  if(!valid.current)return;
  const access={id:r.result.id,token:r.token!};key.current=access;setAccessToken(access.token);
  sessionStorage.setItem(storage,JSON.stringify({...access,waiting}));
  retry(undefined);
  if(waiting)setWait(r.result as Alert);else display(r.result as Ticket);
 },[storage]);
 async function run(work:()=>Promise<void>){
  if(busy)return;
  lock(true);fail("");
  try{await work();}catch(e){fail(e instanceof Error?e.message:"Request interrupted");}
  finally{lock(false);}
 }
 useEffect(()=>{
  valid.current=true;
  const clear=()=>{valid.current=false;sessionStorage.removeItem(storage);sessionStorage.removeItem("bookey-account-invite");location.replace("/search");};
  window.addEventListener("bookey-customer-changed",clear);
  async function restore(){
   const fragment=new URLSearchParams(location.hash.slice(1));
   if(location.hash)history.replaceState(null,"",location.pathname+location.search);
   const invited=fragment.get("invite");
   if(invited){sessionStorage.setItem("bookey-account-invite",invited);join(invited);return;}
   if(!initial&&!fragment.has("id")&&sessionStorage.getItem("bookey-account-invite")){join(sessionStorage.getItem("bookey-account-invite")!);return;}
   const saved=fragment.has("id")?Object.fromEntries(fragment):JSON.parse(sessionStorage.getItem(storage)??"null");
   if(saved?.op){retry(saved);return;}
   if(!saved?.token)return;
   const reply=await request<Ticket|Alert>({cmd:saved.waiting?"poll":"read",id:saved.id},saved.token);
   remember({...reply,token:saved.token},!!saved.waiting);
  }
  void restore().catch(()=>fail("Could not refresh private booking. Reload to retry.")).finally(()=>show(true));
  return ()=>{valid.current=false;window.removeEventListener("bookey-customer-changed",clear);};
 },[initial,storage,remember]);
 async function update<T>(fields:object){
  const auth=key.current!;
  return request<T>({...fields,id:auth.id},auth.token);
 }
 async function refresh(){display((await update<Ticket>({cmd:"read"})).result);review(undefined);link("");}
 async function recover(){
  if(!pending)return;
  remember(await request<Ticket>({cmd:"recover",...pending}));
 }
 function reset(){
  sessionStorage.removeItem(storage);location.replace("/search");
 }
 if(!ready)return <p>Checking for pending requests…</p>;
 if(participant)return <Participant key={identity?.scope} invite={participant}/>;
 if(wait)return <section><h2>Waitlist · {wait.state}</h2><p>Expires {localDate(wait.expires)} Colombo. No reservation. Check here for a demo alert.</p>
 <button disabled={busy} onClick={()=>run(async()=>{
  const r=await update<Alert>({cmd:"poll"});setWait(r.result);setAlert(r.link??"");
 })}>Check for openings</button>
 {alert&&wait.state==="notified"&&<a href="#opening" onClick={e=>{e.preventDefault();void run(async()=>{
  const {result}=await request<Alert>({cmd:"follow"},alert);
  select(result.selection);price((await request<Quote>({cmd:"preview",selection:result.selection})).result);
  setWait(undefined);verify("");number("");
 });}}>Review opening</a>}
 {["pause","cancelWait"].map(cmd=><button key={cmd} disabled={busy} onClick={()=>run(async()=>{setWait((await update<Alert>({cmd})).result);setAlert("");})}>{cmd==="pause"?"Withdraw consent":"Cancel waitlist"}</button>)}
 <p role="status">{message}</p><button onClick={reset}>Leave this view</button></section>;
 if(ticket)return <section><BrandLogo/><h2>{ticket.snapshot.name} · {ticket.state}</h2>
 <p>Plan reference {ticket.id}</p>
 {ticket.state==="held"&&<>
  <Countdown ticket={ticket}/><Prices q={ticket.snapshot}/>
  <ConfirmBooking busy={busy} enabled={false} confirm={async(_,terms)=>{
   lock(true);fail("");
   try{
    const k="bookey-confirm-"+ticket.id+"-"+terms;
    const op=sessionStorage.getItem(k)??operation();sessionStorage.setItem(k,op);
    display((await update<Ticket>({cmd:"confirm",op,terms})).result);
   }catch(e){if(e instanceof Error&&e.message==="terms_changed")throw e;fail("Refresh the plan to check confirmation before retrying.");}
   finally{lock(false);}
  }}/>
 </>}
 {ticket.items.map(item=><article key={item.id}>
  <h3>Week {item.week} · {item.resourceName}</h3>
  <p>{localDate(item.start)} Colombo · {item.durationMinutes} min · {item.state}</p>
  <p>Base {money(item.baseMinor)} · add-ons {money(item.addonsMinor)} · fee {money(item.feeMinor)} · balance {money(item.payment.balanceMinor)} · refund due {money(item.payment.refundDueMinor)}</p>
  {item.state==="confirmed"&&<Transfer access={{id:item.id,token:accessToken}}/>}
  {item.qrPayload&&<><p>{item.id}</p><TicketQr payload={item.qrPayload}/></>}
 </article>)}
 <button onClick={()=>run(refresh)}>Refresh plan</button>
 <button onClick={()=>run(async()=>{
  const {result}=await update<Ticket>({cmd:"read"});
  const download=document.createElement("a");
  download.href=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:"application/json"}));
  download.download="bookey-plan.json";download.click();setTimeout(()=>URL.revokeObjectURL(download.href),10000);
 })}>Download plan receipt</button>
 <button onClick={()=>run(async()=>{await navigator.clipboard.writeText(location.origin+"/reserve/plan#"+new URLSearchParams(key.current!));fail("Private manage link copied. Keep it secret.");})}>Copy private manage link</button>
 {["confirmed","changed"].includes(ticket.state)&&<>
  <h3>Current split · offline records only</h3>
  <p>Extra cents go to the lowest share numbers first. The individual booking balances above reflect changes and refunds.</p>
  {ticket.shares.map(row=><article key={row.seat}><Split row={row}/>
   {row.seat>1&&ticket.state==="confirmed"&&<><Form button={"Create invitation "+row.seat} fail={fail} submit={async fields=>{
    const r=await update<Ticket>({cmd:"invite",seat:row.seat,email:fields.email,op:operation()});
    display(r.result);link(location.origin+"/reserve/plan#invite="+r.invite);
   }}><Field label={"Recipient email "+row.seat} type="email" name="email" required/></Form>
   {row.invited&&<button onClick={()=>run(async()=>{display((await update<Ticket>({cmd:"revoke",seat:row.seat,op:operation()})).result);link("");})}>Revoke invitation {row.seat}</button>}</>}
  </article>)}
  {invite&&<label>Private invitation · valid for 24 hours<input data-sensitive readOnly value={invite}/></label>}
  <h3>Manage future occurrences</h3>
  <Form button="Preview changes" fail={fail} submit={async fields=>{
   const values={week:Number(fields.week),range:fields.range,start:fields.start||undefined,op:operation()};
   intent.current=values;review((await update<Change>({cmd:"previewChange",...values})).result);
  }}>
   <label>Week number<input name="week" type="number" required defaultValue={1} min={1} max={4}/></label>
   <label>Apply to<select name="range"><option value="one">One week</option><option value="remaining">This and remaining weeks</option><option value="all">All future weeks</option></select></label>
   <label>Move first affected start in Colombo or leave blank to cancel<input type="datetime-local" name="start"/></label>
  </Form>
  {change&&<section>{change.changes.map(x=><p key={x.booking}>Week {x.week} · {localDate(x.from)} → {x.to?localDate(x.to):"Cancel"} · {money(x.before.totalMinor)} → {money(x.quote?.totalMinor??0)} · refund due {money(x.quote?.refundDueMinor??x.before.collectedMinor)}</p>)}
   <button disabled={busy} onClick={()=>run(async()=>{display((await update<Ticket>({cmd:"change",...intent.current,revision:change.revision})).result);review(undefined);})}>Apply reviewed changes</button></section>}
 </>}
 <p role="status">{message}</p><CompanyLinks/><button onClick={reset}>Close private plan</button></section>;
 if(pending)return <section><p>Check the original request before starting another.</p><button disabled={busy} onClick={()=>run(recover)}>Recover hold</button>
 <button onClick={reset}>Leave this view</button><p role="status">{message}</p></section>;
 if(!initial)return <p>Open a private plan link or select units from search.</p>;
 return <section>
 <p>{initial.start.replace("T"," ")} Colombo · {initial.minutes} minutes · {initial.players} players per unit</p>
 {!quote&&<Form button="Preview all reservations" fail={fail} submit={async fields=>{
  const chosen={units:initial.units,start:initial.start,slots:initial.slots,minutes:initial.minutes,players:initial.players,
   weeks:Number(fields.weeks),people:Number(fields.people),voucher:fields.voucher||undefined,
   addons:options.filter(a=>Number(fields[a.id])>0).map(a=>({id:a.id,quantity:Number(fields[a.id])}))};
  select(chosen);price((await request<Quote>({cmd:"preview",selection:chosen})).result);
 }}>
  <label>Weekly occurrences<input name="weeks" type="number" min={1} max={4} defaultValue={1} required/></label>
  <label>Equal shares including organizer<input name="people" type="number" min={1} max={32} defaultValue={1} required/></label>
  {options.map(a=><label key={a.id}>{a.name} · {money(a.unitMinor)} per {a.basis}<input type="number" name={a.id} min={0} max={a.maxQuantity} defaultValue={0}/></label>)}
  <label>Voucher for a single unit and week<input data-sensitive autoComplete="off" type="password" name="voucher" minLength={6} maxLength={64}/></label>
 </Form>}
 {quote&&selection&&<>
  <Prices q={quote}/><button disabled={busy} onClick={()=>{price(undefined);verify("");setAlert("");}}>Edit plan</button>
  {quote.pay&&(!quote.conflict||selection.units.length===1&&selection.weeks===1&&!selection.voucher)&&<>
   <Form button="Send verification code" fail={fail} submit={async fields=>{
    const r=await fetch("/api/guest-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(fields)});
    if(!r.ok)throw Error("Verification unavailable. Check contact details and retry later.");
    number(fields.phone);verify((await r.json()).proof);
   }}><Field name="email" label="Email" type="email" required/><Field name="phone" label="Phone (+94)" type="tel" required/></Form>
   {proof&&<Form button={quote.conflict?"Join waitlist":"Verify and hold together"} fail={fail} submit={async fields=>{
    const op=operation();
    const base={proof,op,selection,phone,code:fields.code};
    if(quote.conflict){remember(await request<Alert>({...base,cmd:"wait",consent:fields.consent==="on"}),true);return;}
    sessionStorage.setItem(storage,JSON.stringify({op,proof}));
    try{remember(await request<Ticket>({...base,cmd:"hold",name:fields.name,revision:quote.revision,
     requests:fields.requests??"",teams:initial.teams?Number(initial.teams):undefined,alert:alert||undefined}));}
    catch(e){
     if(e instanceof Error&&["invalid_or_expired_code","quote_changed","hold_limit","invalid_request","rate_limit"].includes(e.message)){
      sessionStorage.removeItem(storage);throw e;
     }
     retry({op,proof});
    }
   }}>
    {quote.conflict?<label><input type="checkbox" required name="consent"/> Notify me in this browser if this slot opens. No reservation is promised.</label>:
     <><Field name="name" label="Guest name" required/><label>Special requests<textarea name="requests" maxLength={1000}/></label></>}
    <Field name="code" label="Email code" required/>
   </Form>}
  </>}
 </>}
 <p role="status">{message}</p>
 </section>;
}
