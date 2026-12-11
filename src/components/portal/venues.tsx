"use client";
import {useEffect,useState} from "react";
import {CompanyLinks} from "@/components/public-shell";
import {Choice,Field,Form,portal,type Values} from "./forms";
import sports from "@/data/sports.json";
import {Calendar} from "./calendar";
export type Resource={id:string;name:string;kind:string;sportId:string|null;capacity:number;listed:boolean;hours:{day:number;opens:string;closes:string}[];
  prices:{category:string;hourly:number;start:string;end:string|null}[]};
export type Venue={id:string;name:string;city:string;kind:string;slug:string;rules:string;published:boolean;approval:boolean;
  slot:number;min:number;max:number;buffer:number;canSchedule:boolean;resources:Resource[]};
type Tenant={id:string;name:string;status:string;demo:boolean;role:string;staff:string[];venues:Venue[]};
type Fail=(s:string)=>void;
function Flag({name,label,value}:{name:string;label:string;value?:boolean}){
  return <label><span><input type="checkbox" name={name} defaultChecked={value}/> {label}</span></label>;
}
function Media({venue,owner,fail}:{venue:Venue;owner:boolean;fail:Fail}){
  const [files,setFiles]=useState<string[]>([]);
  return <details><summary>Venue media and registration</summary>{owner&&<form onSubmit={async e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);data.set("venue",venue.id);
    try{const response=await fetch("/api/portal/media",{method:"POST",body:data});if(!response.ok)throw Error((await response.json()).error);
      setFiles([]);fail("Uploaded.");}catch(error){fail((error as Error).message);}
  }}><fieldset><Choice name="kind" label="File category" options={["photo","registration"]}/>
  <label>File (JPEG, PNG, WebP or registration PDF, up to 5 MiB)<input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf"/></label><button>Upload file</button></fieldset></form>}
  {(owner?["photo","registration"]:["photo"]).map(kind=><button key={kind} onClick={()=>portal<string[]>("media",{venue:venue.id,kind}).then(urls=>{setFiles(urls);fail(urls.length?"":"No files uploaded.");}).catch(e=>fail(e.message))}>View {kind} files</button>)}
  {files.map((url,i)=><p key={url}><a href={url} target="_blank" rel="noreferrer">Open file {i+1}</a></p>)}</details>;
}
export function Venues({fail,actor}:{fail:Fail;actor:string}){
  const [tenants,setTenants]=useState<Tenant[]>([]);
  const [business,setBusiness]=useState(""),[vid,setVenue]=useState(""),[rid,setResource]=useState("");
  useEffect(()=>{portal<Tenant[]>("workspace").then(setTenants).catch(e=>fail(e.message));},[fail]);
  const tenant=tenants.find(t=>t.id===business)??tenants[0];
  const venue=tenant?.venues.find(v=>v.id===vid)??(vid==="new"?undefined:tenant?.venues[0]);
  const resource=venue?.resources.find(r=>r.id===rid)??(rid==="new"?undefined:venue?.resources[0]);
  const owner=tenant?.role==="owner";
  async function save(kind:string,fields:Values){
    const saved=await portal<{id:string}>("setup",{kind,business:tenant.id,venue:venue?.id??null,resource:resource?.id??null,fields});
    if(kind==="venue")setVenue(saved.id);if(kind==="resource")setResource(saved.id);
    setTenants(await portal<Tenant[]>("workspace"));fail("Settings saved.");
  }
  return <><section><h2>My venues</h2>{tenant&&<><label>Business<select aria-label="Selected business" value={tenant.id} onChange={e=>{setBusiness(e.target.value);setVenue("");setResource("");}}>{tenants.map(t=><option key={t.id} value={t.id}>{t.demo?"DEMO · ":""}{t.name}</option>)}</select></label>
    {tenant.status==="past_due"&&<><p>Account past due. Contact support.</p><CompanyLinks/></>}
    <label>Venue<select aria-label="Selected venue" value={venue?.id??"new"} onChange={e=>{setVenue(e.target.value);setResource("");}}>{tenant.venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}{owner&&<option value="new">New venue</option>}</select></label>
    {venue&&<Calendar key={venue.id} venue={venue} actor={actor} fail={fail}/>}
    <details className="venue-configuration" open={!venue||!venue.resources.length}><summary>Venue settings</summary>
    {owner&&<details key={venue?.id??"new"} open={!venue}><summary>Venue profile and booking rules</summary><Form fail={fail} button="Save venue" submit={f=>save("venue",f)}>
      <Field name="name" label="Venue name" defaultValue={venue?.name}/><Field name="slug" label="Public slug" defaultValue={venue?.slug}/>
      <Field name="city" label="City" defaultValue={venue?.city}/><Choice name="kind" label="Venue type" options={["gaming","futsal"]} value={venue?.kind}/>
      <Field name="rules" label="Venue rules" required={false} defaultValue={venue?.rules}/>
      <Field name="slot" label="Slot length (minutes)" type="number" defaultValue={String(venue?.slot??30)}/>
      <Field name="min" label="Minimum slots" type="number" defaultValue={String(venue?.min??1)}/>
      <Field name="max" label="Maximum slots" type="number" defaultValue={String(venue?.max??8)}/>
      <Field name="buffer" label="Buffer (minutes)" type="number" defaultValue={String(venue?.buffer??0)}/>
      <Flag name="approval" label="Require booking approval" value={venue?.approval}/><Flag name="published" label="Publish venue" value={venue?.published}/>
    </Form></details>}
    {venue&&<><Media key={venue.id} owner={owner} venue={venue} fail={fail}/>
    {owner&&<details><summary>Staff permissions</summary><Form button="Save assignment" fail={fail} submit={f=>save("staff",f)}>
      <label>Staff member<select aria-label="Staff member" name="user" required>{tenant.staff.map(id=><option key={id} value={id}>{id}</option>)}</select></label><Flag name="schedule" label="Can schedule bookings and hours"/></Form></details>}
    <label>Resource<select aria-label="Selected resource" value={resource?.id??"new"} onChange={e=>setResource(e.target.value)}>{venue.resources.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}{owner&&<option value="new">New resource</option>}</select></label>
    {owner&&<details key={resource?.id??"new-resource"} open={!resource}><summary>Resource setup</summary><Form fail={fail} button="Save resource" submit={f=>save("resource",f)}><Field name="name" label="Resource name" defaultValue={resource?.name}/>
      <Choice name="kind" label="Resource type" options={["court","pc","console","room"]} value={resource?.kind}/><Field name="capacity" label="Player capacity" type="number" defaultValue={String(resource?.capacity??1)}/>
      <label>Sport<select name="sportId" defaultValue={resource?.sportId??""}><option value="">Sport not specified</option>
        {Object.entries(sports).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <Flag name="listed" label="List resource" value={resource?.listed}/></Form></details>}
    {resource&&<><h3>Published schedule</h3>{resource.hours.map(h=><p key={h.day+h.opens}>{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][h.day-1]} · {h.opens}–{h.closes}</p>)}
    {resource.prices.map((p,i)=><p key={i}>{p.category} · LKR {(p.hourly/100).toFixed(2)} / hour</p>)}
    {venue.canSchedule&&<><details><summary>Weekly hours</summary><Form fail={fail} button="Save hours" submit={f=>save("hours",f)}>
      <Field name="day" label="Weekday (Monday = 1)" type="number" min="1" max="7"/><Field name="opens" label="Opens" type="time" defaultValue="08:00"/><Field name="closes" label="Closes" type="time" defaultValue="18:00"/><Flag name="closed" label="Closed all day"/></Form></details>
      <details><summary>Blackout interval</summary><Form fail={fail} button="Block interval" submit={f=>save("blackout",f)}><Field name="start" label="From (Colombo)" type="datetime-local"/><Field name="end" label="Until (Colombo)" type="datetime-local"/></Form></details></>}
    {owner&&<details><summary>Pricing</summary><Form button="Publish price" fail={fail} submit={f=>save("price",f)}>
    <Choice name="category" label="Price category" options={["base","off_peak","peak","weekend","holiday"]}/><Field name="hourly" label="Hourly price (LKR minor units)" type="number" min="1"/>
    <Field name="start" label="Effective from" type="date"/><Field name="end" label="Through date (optional)" type="date" required={false}/>
    <Field name="from" label="Local start time" type="time" defaultValue="00:00"/><Field name="until" label="Local end time (24:00 for midnight)" defaultValue="24:00"/>
    <Field name="holiday" label="Holiday date for a holiday price" required={false} type="date"/></Form></details>}</>}
    </>}</details></>}</section></>;
}
