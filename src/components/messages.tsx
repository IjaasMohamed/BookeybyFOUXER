"use client";
import {Copy,Feedback,useWords,Required} from "@/i18n/provider";
import {useEffect,useState} from "react";
import {formatLkrMinor} from "@/lib/pricing";
import {account,localDate} from "@/lib/customer/client";
import {Form,portal} from "./portal/forms";
import type {Detail} from "./portal/calendar-types";
import type {IssuedInvoice} from "@/lib/billing-view";
import {InvoiceView} from "./portal/invoice-view";

export type Comment={body:string;kind:string;at:string};
type Ticket={id:string;subject:string;status:string;messages:Comment[]};
type Item={id:string;refundDueMinor?:number;kind:string;booking:string|null;invoice:string|null;notice:string|null;time:string;
 relevant:string|null;read:boolean;past:boolean;channels:Record<string,string>|null};
type Page={items:Item[];more:boolean;unread:number};
function send<T>(request:object,scope?:string){
 return scope?account<T>("messages",scope,{request}):portal<T>("messages",{request});
}

export function Conversation({messages}:{messages:Comment[]}){
 return <>{messages.map((m,i)=><blockquote data-sensitive key={i}>
  <strong>{m.kind==="note"?"Staff only":m.kind==="reply"?"Support reply":"Requester"}</strong> · {localDate(m.at)}
  <p>{m.body}</p></blockquote>)}</>;
}
export function Requests({booking,scope}:{booking:string;scope?:string}){
 const [opened,show]=useState(false),[rows,setRows]=useState<Ticket[]>(),[status,notify]=useState(""),[version,reload]=useState(0);
 useEffect(()=>{
  if(!opened)return;
  let active=true;
  const load=()=>send<Ticket[]>({cmd:"requests",booking},scope).then(next=>{if(active)setRows(next);})
   .catch(()=>{if(active){setRows(undefined);notify("Requests unavailable. Check access and refresh.");}});
  void load();const timer=setInterval(load,5000);
  return ()=>{active=false;clearInterval(timer);};
 },[opened,booking,scope,version]);
 const form=(id?:string)=><Form key={version} fail={notify} button={id?"Add message":"Open support request"}
  submit={async({body})=>{
   await send({cmd:id?"comment":"request",booking,id,body},scope);
   notify(id?"Message added.":"Request opened.");reload(n=>n+1);
  }}><label>{id?"Follow-up":"How can we help?"}<textarea name="body" maxLength={500} required/></label></Form>;
 return <details className="requests" onToggle={e=>show(e.currentTarget.open)}>
  <summary>Booking support</summary>
  {opened&&<><p><Copy en={"Leave out passwords, private links and payment details."}/></p>
   <button onClick={()=>reload(n=>n+1)}>Refresh requests</button><p role="status"><Feedback text={status}/></p>
   {rows?.map(r=><article key={r.id}><strong>{r.status}</strong><p data-sensitive>{r.subject}</p>
    <Conversation messages={r.messages}/>{r.status!=="Resolved"&&form(r.id)}</article>)}
   {rows&&form()}</>}
 </details>;
}
function Destination({item,venue,schedule}:{item:Item;venue?:string;schedule?:boolean}){
 const [invoice,setInvoice]=useState<IssuedInvoice>(),[detail,setDetail]=useState<Detail>(),[error,fail]=useState(false);
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   try{
    if(item.invoice){
     const value=await portal<IssuedInvoice>("billingInvoice",{invoice:item.invoice});
     if(active)setInvoice(value);
    }else{
     const value=await portal<Detail>("bookingDetail",{booking:item.booking,venue});
     if(active)setDetail(value);
    }
    if(active)fail(false);
   }catch{if(active){setInvoice(undefined);setDetail(undefined);fail(true);}}
  };
  void load();const timer=setInterval(load,5000);
  return ()=>{active=false;clearInterval(timer);};
 },[item.booking,item.invoice,venue]);
 if(error)return <p role="alert"><Copy en={"Details unavailable. Check your permissions."}/></p>;
 if(invoice)return <InvoiceView invoice={invoice}/>;
 if(!detail)return <p>Checking access…</p>;
 return <section><h4><Required en={"Booking details"}/></h4><p>{detail.name} · {detail.state} · {localDate(detail.start)} (Colombo)</p>
  {schedule&&<Requests booking={detail.id}/>}</section>;
}
export function Inbox({scope,venue,business,schedule,open}:{scope?:string;venue?:string;business?:string;schedule?:boolean;open?:(booking:string)=>void}){
 const tr=useWords();
 const [filter,choose]=useState("all"),[page,go]=useState(0),[version,reload]=useState(0);
 const [data,set]=useState<Page>(),[error,notify]=useState(""),[selected,select]=useState("");
 useEffect(()=>{
  let active=true;
  const refresh=()=>send<Page>({cmd:"inbox",venue,business,page,filter},scope).then(value=>{
   if(active){set(value);notify("");}
  }).catch(()=>{if(active){set(undefined);notify("Inbox unavailable. Check your access and refresh.");}});
  void refresh();const timer=setInterval(refresh,5000);
  return ()=>{active=false;clearInterval(timer);};
 },[venue,business,scope,page,filter,version]);
 async function mark(id?:string){
  try{await send({cmd:id?"read":"readAll",id,venue,business},scope);reload(n=>n+1);}
  catch{notify("Could not save read state. Refresh and try again.");}
 }
 return <section className="inbox" aria-label={tr("Notification centre")}>
  <header><h3>Notifications</h3>{data&&<strong role="status">{data.unread} unread</strong>}</header>
  <div className="inbox-tools">
   <label>Show updates<select value={filter} onChange={e=>{choose(e.target.value);go(0);select("");}}>
    <option value="all">All updates</option><option value="unread">Unread</option><option value="booking">Bookings</option>
    {!scope&&<><option value="invoice">Invoices</option><option value="announcement">Announcements</option></>}
   </select></label>
   <button onClick={()=>reload(n=>n+1)}>Refresh inbox</button>
   <button disabled={!data?.unread} onClick={()=>mark()}><Required en={"Mark all read"}/></button>
  </div>
  <p><Copy en={"Colombo time · External delivery is off or simulated. Acceptance alone cannot confirm delivery."}/></p>
  {error&&<p role="alert"><Feedback text={error}/></p>}
  {data&&!data.items.length&&<p><Copy en={"No updates here yet. Try another filter."}/></p>}
  {data?.items.map(item=><article key={item.id} className={item.read?"":"unread"}>
   <small>{localDate(item.time)} · {tr(item.read?"Read":"Unread")}{item.past?" · Earlier update":""}</small>
   <h4>{tr(item.kind.replaceAll("_"," "))}</h4>
   {!!item.refundDueMinor&&<p className="refund-review"><strong>{formatLkrMinor(item.refundDueMinor)}</strong> <Required en={"requires offline refund review. Bookey has not sent a refund."}/></p>}
   {item.notice&&<p>{item.notice}</p>}
   {item.relevant&&<p>{tr(item.booking?"Booking time":"Billing date")} · {item.booking?localDate(item.relevant):localDate(item.relevant).split(",")[0]}</p>}
   {item.channels&&<p className="channels">{Object.entries(item.channels).map(([name,state])=>
    <span key={name}>{name} · {state==="accepted"?"Mock accepted":state==="unknown"?"unknown, review needed":state}</span>)}</p>}
   <div className="inbox-tools">
    {!item.read&&<button onClick={()=>mark(item.id)}>Mark read</button>}
    {(item.booking||item.invoice)&&<button onClick={()=>open&&item.booking?open(item.booking):select(selected===item.id?"":item.id)}>
     {selected===item.id?"Close details":item.booking?"View booking":"View invoice"}</button>}
   </div>
   {selected===item.id&&!scope&&<Destination item={item} venue={venue} schedule={schedule}/>}
  </article>)}
  <div className="inbox-tools">{page>0&&<button onClick={()=>go(page-1)}>Previous updates</button>}
   {data?.more&&<button onClick={()=>go(page+1)}>Next updates</button>}</div>
 </section>;
}
export function BusinessInbox({venue,business,schedule}:{venue?:string;business?:string;schedule:boolean}){
 const [opened,show]=useState(false);
 return <details onToggle={e=>show(e.currentTarget.open)}><summary>Notifications and support</summary>
  {opened&&<Inbox venue={venue} business={business} schedule={schedule}/>}</details>;
}

type Health={checked:string;worker:string|null;health:string;routes:Record<string,string>;
 issues:{id:string;channel:string;at:string;attempts:number;state:string;outcome:string}[]};
export function DeliveryHealth(){
 const [health,set]=useState<Health>(),[error,notify]=useState("");
 async function check(id?:string){
  try{set(await send<Health>({cmd:id?"retry":"health",id}));notify("");}
  catch{set(undefined);notify("Check unavailable. Review current access and retry.");}
 }
 return <section className="delivery"><h2>Delivery health</h2>
  <button onClick={()=>check()}>Check worker</button>{error&&<p role="alert"><Feedback text={error}/></p>}
  {!health?<p>No check yet.</p>:<>
   <p>Checked {localDate(health.checked)} (Colombo) · Worker {health.health}
    {health.worker&&" · Last tick "+localDate(health.worker)}<Copy en={". Stale after two minutes."}/></p>
   <p>{["email","sms","whatsapp"].map(c=>c+" · "+(health.routes[c]??"unconfigured")).join(" / ")}</p>
   {!health.issues.length&&<p><Copy en={"No pending failures observed."}/></p>}
   {health.issues.map(j=><article key={j.id}><h3>{j.channel} · {j.state}</h3>
    <p>Attempt {j.attempts} · {j.outcome} · {localDate(j.at)}</p><small data-sensitive>Correlation {j.id}</small>
    {j.state==="unknown"?<p><Copy en={"Reconcile with the provider before any further action. Resend blocked."}/></p>:
     j.state==="dead"?<button onClick={()=>check(j.id)}><Required en={"Retry failed job"}/></button>:<p><Copy en={"Check the next worker tick."}/></p>}
   </article>)}
  </>}
 </section>;
}
