"use client";
import {Copy,Feedback,Required} from "@/i18n/provider";
import {useEffect,useState} from "react";
import {PrivacyQueue} from "./policy";
import {Conversation,type Comment} from "../messages";
import {CompanyLinks} from "@/components/public-shell";
import {company} from "@/config/company";
import {Field,Form,portal,type Business} from "./forms";
import {clock,dayFormat,timestamp} from "./calendar-types";

export type Officer={user:string;email:string;role:"finance"|"support"|"revoked";revision:number};
export type CaseRow={id:string;business:string;opened:string;revision:number;assignee:string|null};
type CaseDetail={messages:Comment[];id:string;revision:number;business:string;venue:string;reason:string;contact:string|null;state:string;start:string;invoiceStatus:string};
export type ViewScope={entry:string;name:string};
type ReadView=ViewScope&{status:string;venues:{name:string;city:string;published:boolean;
 bookings:{resource:string;state:string;start:string;end:string}[]}[]};
const operation=()=>crypto.randomUUID();

export function PlatformAccess({people,rows,refresh,enter}:{people:Officer[];rows:Business[];refresh:()=>Promise<void>;enter:()=>void}){
 const [selected,select]=useState(""),[message,notify]=useState("");
 const person=people.find(p=>p.user===selected);
 return <section className="platform-access">
  <h2>Platform access</h2>
  <details><summary><Copy en={"Finance and Support staff"}/></summary>
   <p><Copy en={"Use a dedicated, confirmed Auth identity. Finance handles invoices. Support handles assigned disputes."}/></p>
   <label>Staff identity<select value={selected} onChange={e=>{select(e.target.value);notify("");}}>
    <option value="">New assignment</option>
    {people.map(p=><option key={p.user} value={p.user}>{p.email} · {p.role}</option>)}
   </select></label>
   <Form key={selected+":"+person?.revision} button="Save platform role" fail={notify} submit={async f=>{
    await portal("assignPlatform",{operation:operation(),user:person?.user??f.user,email:person?.email??f.email,
     role:f.role,reason:f.reason,revision:person?.revision??0});
    await refresh();select(person?.user??f.user);notify("Platform role saved.");
   }}>
    {!person&&<><Field name="user" label="Auth user ID"/><Field name="email" label="Confirmed email" type="email"/></>}
    <label>Platform role<select name="role" required defaultValue={person?.role??""}>
     <option value="">Choose a role</option><option value="finance">Finance</option><option value="support">Support</option>
     {person&&<option value="revoked">Revoke access</option>}
    </select></label>
    <Field name="reason" label="Role change reason"/>
   </Form>
   <button onClick={()=>refresh().then(()=>notify("Roster refreshed.")).catch(e=>notify(e.message))}>Refresh roster</button>
  </details>
  <details><summary>Read-only business view</summary>
   <p><Copy en={"View a business calendar as yourself. All administration is paused across your sessions until you exit."}/></p>
   <Form button="Start read-only view" fail={notify} submit={async f=>{
    await portal("openView",{...f,operation:operation()});enter();
   }}>
    <label>Business to view<select name="business" required defaultValue=""><option value="">Choose a business</option>
     {rows.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <Field name="reason" label="Reason for viewing"/>
   </Form>
  </details>
  <p role="status"><Feedback text={message}/></p>
 </section>;
}

export function CaseControl({item,people,refresh,fail}:{item:CaseRow;people:Officer[];refresh:()=>Promise<void>;fail:(s:string)=>void}){
 const support=people.filter(p=>p.role==="support");
 return <div className="case-control">
  <p>Assigned to {support.find(p=>p.user===item.assignee)?.email??"nobody"}</p>
  <Form fail={fail} button={item.assignee?"Reassign case":"Assign case"} submit={async f=>{
   await portal("assignCase",{...f,operation:operation(),caseId:item.id,revision:item.revision});await refresh();fail("Case assignment saved.");
  }}>
   <label>Support officer<select name="user" required defaultValue=""><option value="">Choose an officer</option>
    {support.filter(p=>p.user!==item.assignee).map(p=><option key={p.user} value={p.user}>{p.email}</option>)}
   </select></label>
   <Field name="reason" label="Assignment reason"/>
  </Form>
  <Resolution item={item} fail={fail} refresh={refresh}/>
 </div>;
}

function Resolution({item,fail,refresh}:{item:Pick<CaseRow,"id"|"revision">;fail:(s:string)=>void;refresh:()=>Promise<void>}){
 return <Form fail={fail} button="Resolve dispute" submit={async f=>{
  await portal("closeCase",{...f,caseId:item.id,revision:item.revision,operation:operation()});
  await refresh();fail("Dispute resolved.");
 }}><Field name="reason" label="Resolution"/></Form>;
}

export function Support(){
 const [rows,setRows]=useState<CaseRow[]>(),[selected,select]=useState(""),[draft,newDraft]=useState(0);
 const [detail,show]=useState<CaseDetail|null>(null),[message,notify]=useState("");
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    const list=await portal<CaseRow[]>("caseQueue");
    if(!active)return;
    setRows(list);
    if(selected){
     if(!list.some(item=>item.id===selected)){show(null);select("");notify("Case no longer assigned.");return;}
     const data=await portal<CaseDetail>("caseDetail",{caseId:selected});
     if(active)show(data);
    }
   }catch{
    if(active){show(null);setRows(undefined);select("");notify("Cases unavailable. Checking current access.");}
   }
   if(active)timer=setTimeout(load,3000);
  }
  void load();return ()=>{active=false;clearTimeout(timer);};
 },[selected]);
 return <section className="support-desk">
  <PrivacyQueue/>
  <p className="eyebrow">{company.name} · Support</p><h2>Assigned disputes</h2>
  <p role="status"><Feedback text={message}/></p>
  {rows?.length===0&&<p><Copy en={"No open cases assigned."}/></p>}
  {rows?.map((item,index)=><article key={item.id}><div><strong>{item.business}</strong>
   <p>Opened {timestamp(item.opened)}</p></div><button onClick={()=>{if(selected!==item.id){notify("");show(null);select(item.id);}}}
    aria-pressed={selected===item.id}>Open case {index+1}</button></article>)}
  {detail&&<section key={detail.id} className="support-case">
   <h3>{detail.venue}</h3><p>{timestamp(detail.start)} · {detail.state.replaceAll("_"," ")}</p>
   <p data-sensitive>{detail.reason}</p>
   <p data-sensitive>Booking phone · {detail.contact??"Not supplied"}</p>
   <p>Latest invoice · {detail.invoiceStatus.replaceAll("_"," ")}</p>
   <Conversation messages={detail.messages}/>
   <Form key={draft} button="Save case message" fail={notify} submit={async f=>{
    try{
     await portal("messages",{request:{cmd:"comment",id:detail.id,revision:detail.revision,...f}});
     newDraft(n=>n+1);notify("Case message saved.");
    }catch{show(null);select("");notify("Case unavailable. Check current assignment.");}
   }}>
    <label>Visibility<select name="kind"><option value="note">Private staff note</option>
     <option value="reply">Reply to requester</option></select></label>
    <label>Case message<textarea name="body" required maxLength={500}/></label>
   </Form>
   <Resolution item={detail} fail={s=>{notify(s);if(s){show(null);select("");}}} refresh={async()=>{show(null);select("");setRows(undefined);}}/>
  </section>}
  <details><summary>Help</summary><CompanyLinks/></details>
 </section>;
}

export function BusinessView({scope,exit}:{scope:ViewScope;exit:()=>void}){
 const [day,setDay]=useState(()=>dayFormat.format(new Date()));
 return <div className="business-view">
  <ViewBanner key={scope.entry} scope={scope} exit={exit}/>
  <label>Calendar date (Colombo)<input type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/></label>
  <ViewCalendar key={scope.entry+day} entry={scope.entry} day={day}/>
 </div>;
}

function ViewBanner({scope,exit}:{scope:ViewScope;exit:()=>void}){
 const [error,notify]=useState("");
 return <div className="view-banner" role="region" aria-label="Read-only business view">
  <div><strong>Read-only · {scope.name}</strong><p>{company.name} <Copy en={"administrator · activity logged"}/></p></div>
  <button onClick={()=>portal("exitView",{entry:scope.entry,operation:operation()}).then(exit).catch(e=>notify(e.message))}>Exit view</button>
  {error&&<p role="alert"><Feedback text={error}/></p>}
 </div>;
}

function ViewCalendar({entry,day}:{entry:string;day:string}){
 const [data,show]=useState<ReadView>();
 const [message,notify]=useState(""),[revision,retry]=useState(0);
 useEffect(()=>{
  let active=true;
  portal<ReadView>("businessView",{day}).then(view=>{
   if(!active)return;
   if(view.entry===entry)show(view);
   else notify("The view changed. Checking the current business.");
  }).catch(()=>{if(active)notify("Could not load the calendar.");});
  return ()=>{active=false;};
 },[entry,day,revision]);
 if(message)return <p role="alert"><Feedback text={message}/> <button onClick={()=>{notify("");retry(x=>x+1);}}><Required en={"Retry"}/></button></p>;
 if(!data)return <p role="status">Loading calendar…</p>;
 return <section><h2><Required en={"Booking calendar"}/></h2><p>Account · {data.status.replaceAll("_"," ")}</p>
   {!data.venues.length&&<p>No venues yet.</p>}
   {data.venues.map((venue,i)=><section key={i}><h3>{venue.name}</h3><p>{venue.city} · {venue.published?"Published":"Unpublished"}</p>
    {!venue.bookings.length&&<p><Copy en={"No bookings on this date."}/></p>}
    {venue.bookings.map((booking,j)=><article key={j}><strong>{booking.resource}</strong>
     <span>{clock.format(new Date(booking.start))}–{clock.format(new Date(booking.end))} · {booking.state.replaceAll("_"," ")}</span>
    </article>)}
   </section>)}
 </section>;
}
