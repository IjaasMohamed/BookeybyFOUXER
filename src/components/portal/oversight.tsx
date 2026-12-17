"use client";
import {Copy,Required} from "@/i18n/provider";
import {useEffect,useState} from "react";
import {Field,Form,portal,type Business} from "./forms";
import {PlatformControls} from "./platform-controls";
import {CaseControl,type Officer,type CaseRow} from "./platform-access";
import {VenueServiceFee,type ReviewVenue} from "./venue-service-fee";
type Overview={audit:{business:string;actor:string;event:string;reason:string;recorded_at:string}[];
  bookings:{id:string;business:string;state:string;starts:string}[]; disputes:{id:string;booking_id:string;reason:string;resolution:string|null}[];
  sync:{business_id:string;phase:string}[]};
export function Oversight({actor,rows,fail,refresh,people}:{people:Officer[];actor:string;rows:Business[];fail:(s:string)=>void;refresh:()=>Promise<void>}) {
  const [queue,setQueue]=useState<CaseRow[]>([]);
  useEffect(()=>{
    let current=true;
    portal<CaseRow[]>("caseQueue").then(list=>{if(current)setQueue(list);}).catch(e=>{if(current)fail(e.message);});
    return ()=>{current=false;};
  },[rows,fail]);
  const [data,setData]=useState<Overview>();
  useEffect(()=>{portal<Overview>("oversight").then(setData).catch(e=>fail(e.message));},[rows,fail]);
  const [venues,setVenues]=useState<ReviewVenue[]|null>(null);
  const [docs,setDocs]=useState<string[]>([]);
  const [venueListError,setVenueListError]=useState(false);
  useEffect(()=>{
    let active=true;
    portal<ReviewVenue[]>("reviewVenues").then(list=>{if(active){setVenues(list);setVenueListError(false);}})
      .catch(()=>{if(active)setVenueListError(true);});
    return ()=>{active=false;};
  },[rows]);
  const refreshVenues=async()=>{
    try{const updated=await portal<ReviewVenue[]>("reviewVenues");setVenues(updated);setVenueListError(false);return updated;}
    catch(error){setVenueListError(true);throw error;}
  };
  return <section><h2>Operations</h2><PlatformControls rows={rows}/><VenueServiceFee actor={actor} businesses={rows} venues={venues} listError={venueListError} refresh={refreshVenues}/><p><Copy en={"Manual status changes override automatic subscription suspension until an administrator enables it again."}/></p><Form button="Update status" fail={fail} submit={async f=>{
    const r=await portal<{failed:number}>("lifecycle",f);await refresh();fail(r.failed?"Status saved. Auth synchronization needs retry.":"Status saved.");
  }}><label><Required en={"Business"}/><select aria-label="Business" name="business" required>{rows.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  <label>Status<select aria-label="Status" name="target">{["active","past_due","suspended","revoked"].map(s=><option key={s} value={s}>{s.replace("_"," ")}</option>)}</select></label><Field name="reason" label="Reason"/></Form>
  {data?.sync.map(s=><article key={s.business_id+s.phase}>{rows.find(b=>b.id===s.business_id)?.name} · Auth {s.phase}
  <button onClick={()=>portal("sync",{business:s.business_id}).then(refresh).catch(e=>fail(e.message))}><Required en={"Retry Auth sync"}/></button></article>)}
  <details><summary>Private registration documents</summary><Form fail={fail} button="Load documents" submit={async f=>{
    setDocs([]);const links=await portal<string[]>("media",{venue:f.venue,kind:"registration"});setDocs(links);if(!links.length)fail("No registration documents.");
  }}><label>Venue<select name="venue" required aria-label="Review venue">{(venues??[]).map(v=><option key={v.id} value={v.id}>{v.business} · {v.name}</option>)}</select></label></Form>
  {docs.map((link,i)=><p key={link}><a href={link} target="_blank" rel="noreferrer">Registration document {i+1}</a></p>)}</details>
  <h3>Booking oversight</h3>{!data?.bookings.length && <p><Copy en={"No reservations to review."}/></p>}
  {data?.bookings.map(r=><details key={r.id}><summary>{r.business} · {r.state} · {new Date(r.starts).toLocaleString("en-GB",{timeZone:"Asia/Colombo"})}</summary>
    <Form fail={fail} button="Open dispute" submit={async f=>{await portal("dispute",{...f,booking:r.id});await refresh();}}><Field name="reason" label="Dispute reason"/></Form></details>)}
  <h3>Disputes</h3>{!data?.disputes.length && <p>No disputes.</p>}{data?.disputes.map(d=><article className="dispute-row" key={d.id}><strong>{d.reason} · {d.resolution??"Open"}</strong>
    {!d.resolution&&queue.filter(item=>item.id===d.id).map(item=><CaseControl key={item.id+item.revision} item={item} people={people} refresh={refresh} fail={fail}/>)}</article>)}
  <h3>Audit log</h3>{!data?.audit.length && <p>No recorded changes.</p>}{data?.audit.map((a,i)=><p key={i}>{a.business} · {a.event} · {a.reason} <small>{a.recorded_at} · {a.actor}</small></p>)}
  </section>;
}
