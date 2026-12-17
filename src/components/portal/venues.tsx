"use client";
import {OfferEditor} from "@/components/transfers";
import {Copy,useWords,Required} from "@/i18n/provider";
import {BusinessInbox} from "../messages";
import {Analytics} from "./analytics";
import {QuestionDesk} from "@/components/community/questions";
import {CommunitySection} from "@/components/community/panel";
import {useEffect,useState} from "react";
import {CompanyLinks} from "@/components/public-shell";
import {Choice,Field,Form,portal,type Values} from "./forms";
import sports from "@/data/sports.json";
import {VenueConfiguration,WeeklyHours,PriceEditor,type Configuration} from "./venue-configuration";
import {formatLkrMinor} from "@/lib/pricing";
import {Calendar} from "./calendar";
import {StaffAccess} from "./staff-access";
import {BusinessUpdates} from "./platform-controls";
import {Statement} from "./invoice-view";
export type Resource={id:string;name:string;kind:string;sportId:string|null;capacity:number;listed:boolean;hours:{day:number;opens:string;closes:string;sourceDay?:number|null}[];
  prices:{category:string;hourly:number;basis:"unit_hour"|"player_hour";start:string;end:string|null;from:string;until:string;holiday:string|null;startDate:string;throughDate:string|null}[]};
export type Venue={id:string;name:string;city:string;kind:string;slug:string;rules:string;published:boolean;approval:boolean;
  configuration?:Configuration;slot:number;min:number;max:number;buffer:number;canSchedule:boolean;manager?:boolean;revision?:number;resources:Resource[]};
type Tenant={id:string;name:string;status:string;demo:boolean;role:string;staff:string[];venues:Venue[]};
type Fail=(s:string)=>void;
function Flag({name,label,value}:{name:string;label:string;value?:boolean}){
  return <label><span><input type="checkbox" name={name} defaultChecked={value}/> {label}</span></label>;
}
function Media({venue,owner,fail}:{venue:Venue;owner:boolean;fail:Fail}){
 const [files,setFiles]=useState<string[]>([]);
 if(!owner)return null;
 return <details><summary>Private registration documents</summary><p><Copy en={"Registration PDFs are private. They never appear in the venue gallery."}/></p>
  <form onSubmit={async event=>{
   event.preventDefault();const data=new FormData(event.currentTarget);data.set("venue",venue.id);data.set("kind","registration");
   const fieldset=event.currentTarget.querySelector("fieldset")!;fieldset.disabled=true;
   try{const response=await fetch("/api/portal/media",{method:"POST",body:data});if(!response.ok)throw Error((await response.json()).error);setFiles([]);fail("Private document uploaded.");}
   catch(error){fail((error as Error).message);}finally{fieldset.disabled=false;}
  }}><fieldset><label><Copy en={"Registration PDF (up to 5 MiB)"}/><input type="file" name="file" required accept="application/pdf"/></label><button>Upload registration document</button></fieldset></form>
  <button onClick={()=>portal<string[]>("media",{venue:venue.id,kind:"registration"}).then(urls=>{setFiles(urls);fail(urls.length?"":"No registration documents uploaded.");}).catch(error=>fail(error.message))}>View registration documents</button>
  {files.map((url,i)=><p key={url}><a href={url} target="_blank" rel="noreferrer">Open private document {i+1}</a></p>)}</details>;
}
export function Venues({fail,actor,onAccess}:{fail:Fail;actor:string;onAccess:()=>void}){
  const tr=useWords();
 const [tenants,setTenants]=useState<Tenant[]>([]);
  const [business,setBusiness]=useState(""),[vid,setVenue]=useState(""),[rid,setResource]=useState("");
  useEffect(()=>{portal<Tenant[]>("workspace").then(setTenants).catch(e=>fail(e.message));},[fail]);
  const tenant=tenants.find(t=>t.id===business)??tenants[0];
  const venue=tenant?.venues.find(v=>v.id===vid)??(vid==="new"?undefined:tenant?.venues[0]);
  const resource=venue?.resources.find(r=>r.id===rid)??(rid==="new"?undefined:venue?.resources[0]);
  const owner=tenant?.role==="owner";
  const configure=owner||!!venue?.manager;
  const refresh=async()=>setTenants(await portal<Tenant[]>("workspace"));
  async function save(kind:string,fields:Values){
    const saved=await portal<{id:string}>("setup",{kind,business:tenant.id,venue:venue?.id??null,resource:resource?.id??null,fields});
    if(kind==="venue")setVenue(saved.id);if(kind==="resource")setResource(saved.id);
    setTenants(await portal<Tenant[]>("workspace"));fail("Settings saved.");
  }
  return <><section><h2><Required en={"My venues"}/></h2>{tenant&&<><label><Required en={"Business"}/><select aria-label={tr("Selected business")} value={tenant.id} onChange={e=>{setBusiness(e.target.value);setVenue("");setResource("");}}>{tenants.map(t=><option key={t.id} value={t.id}>{t.demo?"DEMO · ":""}{t.name}</option>)}</select></label>
    {tenant.status==="past_due"&&<><p><Copy en={"Account past due. Contact support."}/></p><CompanyLinks/></>}
    <label>Venue<select aria-label={tr("Selected venue")} value={venue?.id??"new"} onChange={e=>{setVenue(e.target.value);setResource("");}}>{tenant.venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}{owner&&<option value="new">New venue</option>}</select></label>
    <BusinessUpdates onAccess={onAccess} key={"updates-"+tenant.id} business={tenant.id} calendar={!!venue}/>
    {venue?<BusinessInbox key={"messages-"+venue.id} venue={venue.id} schedule={owner||venue.canSchedule}/>:
     owner&&<BusinessInbox key={"messages-"+tenant.id} business={tenant.id} schedule={false}/>}
    {owner&&<Statement key={tenant.id} business={tenant.id} ownerWorkspace={{manualPastDue:tenant.status==="past_due"}}/>}
    {owner&&<StaffAccess key={"team-"+tenant.id} business={tenant}/>}
    {!owner&&venue&&<p className="access-role">{venue.manager?"Manager":venue.canSchedule?"Scheduling Staff":"Restricted Staff"} · {venue.name}</p>}
    {owner&&venue&&<Analytics key={"analysis"+venue.id} venue={venue}/>}
    {venue&&(configure||venue.canSchedule)&&<CommunitySection key={"customers"+venue.id} mode="customers" venue={venue.id}/>}
    {venue&&owner&&<OfferEditor key={"offer"+venue.id} venue={venue.id} actor={actor}/>}
    {venue&&configure&&<QuestionDesk key={venue.id} venue={venue.id}/>}
    {venue&&configure&&<CommunitySection key={"reviews"+venue.id} mode="deskReviews" venue={venue.id}/>}
    {venue&&<Calendar onAccess={onAccess} key={venue.id} venue={venue} actor={actor} fail={fail}/>}
    <details className="venue-configuration" open={!venue||!venue.resources.length}><summary>Venue settings</summary>
    {configure&&<details key={venue?.id??"new"} open={!venue}><summary><Copy en={"Venue profile and booking rules"}/></summary><Form fail={fail} button="Save venue" submit={f=>save("venue",f)}>
      <Field name="name" label="Venue name" defaultValue={venue?.name}/><Field name="slug" label="Public slug" defaultValue={venue?.slug}/>
      <Field name="city" label="City" defaultValue={venue?.city}/><Choice name="kind" label="Venue type" options={["sports","mixed","gaming","futsal"]} value={venue?.kind??"sports"}/>
      <Field name="rules" label="Venue rules" required={false} defaultValue={venue?.rules}/>
      <Field name="slot" label="Slot length (minutes)" type="number" defaultValue={String(venue?.slot??30)}/>
      <Field name="min" label="Minimum slots" type="number" defaultValue={String(venue?.min??1)}/>
      <Field name="max" label="Maximum slots" type="number" defaultValue={String(venue?.max??8)}/>
      <Field name="buffer" label="Buffer (minutes)" type="number" defaultValue={String(venue?.buffer??0)}/>
      <Flag name="approval" label="Require booking approval" value={venue?.approval}/><Flag name="published" label="Publish venue" value={venue?.published}/>
    </Form></details>}
    {venue&&<><VenueConfiguration key={venue.id} venue={venue} owner={configure} depositAllowed={owner} refresh={refresh}/><Media key={venue.id} owner={owner} venue={venue} fail={fail}/>
    <label>Resource<select aria-label={tr("Selected resource")} value={resource?.id??"new"} onChange={e=>setResource(e.target.value)}>{venue.resources.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}{configure&&<option value="new">New resource</option>}</select></label>
    {configure&&<details key={resource?.id??"new-resource"} open={!resource}><summary>Resource setup</summary><Form fail={fail} button="Save resource" submit={f=>save("resource",f)}><Field name="name" label="Resource name" defaultValue={resource?.name}/>
      <Choice name="kind" label="Resource type" options={["court","table","pool","lane","console","pc","room","area"]} value={resource?.kind}/><Field name="capacity" label="Maximum players (exclusive reservation)" type="number" defaultValue={String(resource?.capacity??1)}/>
      <label><Required en={"Sport"}/><select name="sportId" aria-label={tr("Sport")} defaultValue={resource?.sportId??""}><option value="">Sport not specified</option>
        {Object.entries(sports).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <Flag name="listed" label="List resource" value={resource?.listed}/></Form></details>}
    {resource&&<><h3>Published schedule</h3>{resource.hours.map(h=><p key={h.day+h.opens}>{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][h.day-1]} · {h.opens}–{h.closes}</p>)}
    {resource.prices.map((p,i)=><p key={i}>{p.category} · {formatLkrMinor(p.hourly)} {p.basis==="player_hour"?"per player per hour":"per unit per hour"}</p>)}
    {venue.canSchedule&&<><WeeklyHours key={resource.id} venue={venue} resource={resource} refresh={refresh}/>
      <details><summary>Blackout interval</summary><Form fail={fail} button="Block interval" submit={f=>save("blackout",f)}><Field name="start" label="From (Colombo)" type="datetime-local"/><Field name="end" label="Until (Colombo)" type="datetime-local"/></Form></details></>}
    {configure&&<PriceEditor key={resource.id} resource={resource} save={f=>save("price",f)} fail={fail}/>}</>}
    </>}</details></>}</section></>;
}
