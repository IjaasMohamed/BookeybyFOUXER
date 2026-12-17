"use client";
import {Copy,Feedback,Required} from "@/i18n/provider";
import {useEffect,useRef,useState} from "react";
import type {AuditPage} from "@/lib/portal/audit-csv";
import {Editor} from "./editor";
import {Field,Form,portal,PortalRequestError,type Business} from "./forms";
import {timestamp} from "./calendar-types";

type Decision={visible_from?:string;visible_until?:string;revision:number;actor:string;recorded_at:string;decision:string;reason:string;body:string|null};
type Listing={id:string;name:string;published:boolean;visible:boolean;history:Decision[]};
type Room={history:Decision[];venues:Listing[];notice:Decision|null;live:boolean;flag:Decision|null};
type Change={starts?:string;ends?:string;kind:"listing"|"notice"|"calendar_link";target:string;decision:string;revision:number;body?:string;reason:string};
type Save=(change:Change)=>Promise<void>;

function Provenance({item}:{item:Decision}){
 return <p><strong>Revision {item.revision} · {item.decision}</strong> · {timestamp(item.recorded_at)}
  <br/>{item.reason}<br/><small data-sensitive>Actor {item.actor}</small></p>;
}

function Moderation({audience,venues,save,fail,selected,select}:{audience:string;venues:Listing[];save:Save;fail:(s:string)=>void;
 selected:string;select:(id:string)=>void}){
 const venue=venues.find(v=>v.id===selected)??venues[0];
 const latest=venue?.history[0],held=latest?.decision==="hold";
 return <section className="listing-controls"><p className="eyebrow">{audience}</p><h3>Listing moderation</h3>
  {!venue?<p>No venues registered.</p>:<>
   <label>Listing to review<select value={venue.id} onChange={e=>select(e.target.value)}>
    {venues.map(v=><option key={v.id} value={v.id}>{v.name} · {v.history[0]?.decision==="hold"?"Held":"Clear"}</option>)}
   </select></label>
   <p>Owner · {venue.published?"Published":"Unpublished"}<br/>Moderation · {held?"Held":"Clear"}<br/>Guests · {venue.visible?"Visible":"Hidden"}</p>
   <Form key={venue.id+latest?.revision} fail={fail} button={held?"Release listing":"Hold listing"}
    submit={f=>save({kind:"listing",target:venue.id,revision:latest?.revision??0,decision:held?"release":"hold",reason:f.reason})}>
    <Field label="Moderation reason" name="reason"/>
   </Form>
   <h4>Latest decisions</h4>
   {!latest&&<p>No decisions yet.</p>}
   {venue.history.map(item=><Provenance key={item.revision} item={item}/>)}
  </>}
 </section>;
}

function Publishing({audience,business,room,save,fail}:{audience:string;business:string;room:Room;save:Save;fail:(s:string)=>void}){
 const {notice,flag,live}=room;
 const draft=notice?.decision==="draft",enabled=flag?.decision==="enable";
 const base={kind:"notice" as const,target:business,revision:notice?.revision??0};
 return <>
  <section className="notice-controls"><p className="eyebrow">{audience}</p><h3>Private announcement</h3>
   <p><Copy en={"Only active members of this business can read a published message."}/> {live?"A message is live.":"Nothing is live."}</p>
   {notice&&<Provenance item={notice}/>}
   {notice?.visible_from&&notice.visible_until&&<p>Colombo · {timestamp(notice.visible_from)} – {timestamp(notice.visible_until)}</p>}
   <details><summary>Announcement history</summary>{room.history.map(n=><article key={n.revision}>
    <Provenance item={n}/><p>{n.body}</p></article>)}</details>
   {notice?.body&&<blockquote><strong>{draft?"Draft preview":"Published message"}</strong><p>{notice.body}</p></blockquote>}
   {draft&&<Form button="Publish preview" fail={fail} submit={f=>save({...base,decision:"publish",reason:f.reason})}>
    <Field name="reason" label="Publication reason"/>
   </Form>}
   {notice&&notice.decision!=="archive"&&<Form button="Archive announcement" fail={fail} submit={f=>save({...base,decision:"archive",reason:f.reason})}>
    <Field name="reason" label="Archive reason"/>
   </Form>}
   <Form button="Save draft" fail={fail} submit={f=>save({...base,decision:"draft",body:f.body,reason:f.reason,
    starts:f.starts?new Date(f.starts+"Z").toISOString():undefined,ends:f.ends?new Date(f.ends+"Z").toISOString():undefined})}>
    <p><Copy en={"Enter both UTC times or leave both blank for seven days from drafting. Maximum 90 days."}/></p>
    <Field name="starts" type="datetime-local" label="Visible from (UTC)" required={false}/>
    <Field name="ends" type="datetime-local" label="Visible until (UTC)" required={false}/>
    <label>Announcement text<textarea name="body" maxLength={800} required defaultValue={draft?notice.body??"":""}/></label>
    <Field name="reason" label="Draft reason"/>
   </Form>
  </section>
  <section className="flag-controls"><p className="eyebrow">{audience}</p><h3>Workspace feature</h3>
   <p>Calendar shortcut · {enabled?"On":"Off"}<Copy en={". Adds a link to the selected venue’s calendar."}/></p>
   {flag&&<Provenance item={flag}/>}
   <Form fail={fail} button={enabled?"Disable shortcut":"Enable shortcut"} submit={f=>save({
    kind:"calendar_link",target:business,decision:enabled?"disable":"enable",revision:flag?.revision??0,reason:f.reason})}>
    <Field name="reason" label="Feature reason"/>
   </Form>
  </section>
 </>;
}

function Audit({business,audience}:{business:string;audience:string}){
 const [page,show]=useState<AuditPage>(),[days,setDays]=useState(7),[limit,setLimit]=useState(25);
 const [message,notify]=useState(""),[busy,setBusy]=useState(false);
 async function run(download:boolean){
  setBusy(true);notify("");
  try{
   if(!download){show(await portal<AuditPage>("scopedAudit",{business,days,limit}));return;}
   const result=await portal<{csv:string;count:number;truncated:boolean}>("exportAudit",{business,days,limit});
   const url=URL.createObjectURL(new Blob([result.csv],{type:"text/csv;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="bookey-audit.csv";link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   notify("Exported "+result.count+" entries."+(result.truncated?" Older entries omitted.":""));
  }catch{show(undefined);notify("Audit unavailable. Check your access and try again.");}
  finally{setBusy(false);}
 }
 return <section className="audit-controls"><p className="eyebrow">{audience}</p><h3>Business audit</h3>
  <p><Copy en={"Newest first. Export reads current records again. Free text and message content are excluded."}/></p>
  <label>Audit period<select disabled={busy} value={days} onChange={e=>{setDays(Number(e.target.value));show(undefined);notify("");}}>
   {[1,7,30].map(d=><option key={d} value={d}>Last {d*24} hours</option>)}</select></label>
  <label>Maximum entries<select disabled={busy} value={limit} onChange={e=>{setLimit(Number(e.target.value));show(undefined);notify("");}}>
   {[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
  <button disabled={busy} onClick={()=>run(false)}>Review audit</button>{" "}
  {page&&<button disabled={busy} onClick={()=>run(true)}>Download CSV</button>}
  <p role="status"><Feedback text={message}/></p>
  {page&&<><p>{page.rows.length} entries. {page.truncated?"Older entries omitted.":""}</p>
   {page.rows.map(row=><article key={row.source+row.ref}><strong>{row.action}</strong> · {timestamp(row.recorded_at)}
    <small>{row.source}{row.revision!==null?" · revision "+row.revision:""}</small>
    <small data-sensitive>Actor {row.actor}<br/>Target {row.target}<br/>Correlation {row.operation??"Unavailable"}</small>
   </article>)}</>}
 </section>;
}

function Controls({business,audience}:{business:string;audience:string}){
 const [room,setRoom]=useState<Room>(),[message,notify]=useState(""),[reload,refresh]=useState(0);
 const [selected,select]=useState(""),[saving,setSaving]=useState(false),[uncertain,mark]=useState(false);
 const pending=useRef<{command:Change;operation:string}|null>(null);
 useEffect(()=>{
  let active=true;
  portal<Room>("controlRoom",{business}).then(r=>{if(active)setRoom(r);})
   .catch(()=>{if(active)notify("Controls unavailable. Refresh to retry.");});
  return ()=>{active=false;};
 },[business,reload]);
 const save:Save=async change=>{
  if(saving)return;
  if(pending.current)throw new Error("Retry the pending decision or refresh to check its result.");
  pending.current={command:change,operation:crypto.randomUUID()};
  await send();
 };
 async function send(){
  const request=pending.current;
  if(!request||saving)return;
  setSaving(true);mark(false);
  try{
   const result=await portal<{revision:number;replayed:boolean}>("controlChange",{business,...request.command,operation:request.operation});
   pending.current=null;setRoom(undefined);refresh(n=>n+1);
   notify((result.replayed?"Already recorded":"Recorded")+" · revision "+result.revision+".");
  }catch(error){
   if(error instanceof PortalRequestError&&error.status<500){pending.current=null;notify(error.message);}
   else {mark(true);notify("Result unknown. Retry the same decision or refresh.");}
  }finally{setSaving(false);}
 }
 return <>
  <button disabled={saving} onClick={()=>{pending.current=null;mark(false);notify("");setRoom(undefined);refresh(n=>n+1);}}>Refresh controls</button>
  <p role="status"><Feedback text={message}/></p>
  {uncertain&&<button onClick={send}><Required en={"Retry decision"}/></button>}
  {room&&<>
   <Moderation audience={audience} selected={selected} select={select} venues={room.venues} save={save} fail={notify}/>
   {room.venues.length>0&&<Editor venue={room.venues.find(v=>v.id===selected)??room.venues[0]}/>}
   <Publishing audience={audience} business={business} room={room} save={save} fail={notify}/>
   <Audit audience={audience} business={business}/>
  </>}
 </>;
}

export function PlatformControls({rows}:{rows:Business[]}){
 const [business,select]=useState("");
 const selected=rows.find(b=>b.id===business);
 return <section className="platform-controls"><h2>Platform controls</h2>
  <label>Business and audience<select value={business} onChange={e=>select(e.target.value)}>
   <option value="">Choose a business</option>
   {rows.map(b=><option key={b.id} value={b.id}>{b.demo?"DEMO · ":""}{b.name}</option>)}
  </select></label>
  {selected&&<><p><strong>{selected.name}</strong> · {selected.status.replaceAll("_"," ")}</p>
   <Controls key={business} business={business} audience={(selected.demo?"DEMO · ":"")+selected.name}/></>}
 </section>;
}

export function BusinessUpdates({business,calendar,onAccess}:{business:string;calendar:boolean;onAccess:()=>void}){
 const [updates,set]=useState<{notice:string|null;calendarLink:boolean}>();
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    const next=await portal<{notice:string|null;calendarLink:boolean}>("businessUpdates",{business,observe:true});
    if(active)set(next);
   }catch(error){
    if(!active)return;
    set(undefined);
    if(error instanceof PortalRequestError&&[401,403].includes(error.status)){onAccess();return;}
    // Transient failures clear stale content but keep the next refresh scheduled.
   }
   if(active)timer=setTimeout(load,4000);
  }
  void load();return ()=>{active=false;clearTimeout(timer);};
 },[business,onAccess]);
 if(!updates?.notice&&!(updates?.calendarLink&&calendar))return null;
 return <aside className="business-updates" aria-label="Business updates">
  {updates.notice&&<><h3>Private announcement</h3><p>{updates.notice}</p></>}
  {updates.calendarLink&&calendar&&<a href="#calendar-title"><Copy en={"Jump to booking calendar"}/></a>}
 </aside>;
}
