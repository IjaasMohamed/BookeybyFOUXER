"use client";
import {Feedback,Copy,Required} from "@/i18n/provider";
import Image from "next/image";
import {useState,type ReactNode} from "react";
import {Form,Field,Choice,portal,type Values} from "./forms";
import type {Venue,Resource} from "./venues";
import {lkrInput,formatLkrMinor} from "@/lib/pricing";

export type Configuration={
 description:string;address:string;area:string;latitude:number|null;longitude:number|null;facilities:string[];cancellationDisclosure:string;
 depositKind:"none"|"fixed"|"percent";depositValue:number;profileComplete:boolean;
 addons:{id:string;name:string;description:string;unitMinor:number;basis:"booking"|"player";maxQuantity:number;enabled:boolean}[];
 gallery:{id:string;alt:string;position:number;cover:boolean;enabled:boolean}[];
};
function Toggle({name,label,value=false}:{name:string;label:string;value?:boolean}){
 return <label><span><input key={value?"checked":"unchecked"} type="checkbox" name={name} defaultChecked={value}/> {label}</span></label>;
}
function SettingsForm({children,button,save}:{children:ReactNode;button:string;save:(values:Values)=>Promise<void>}){
 const [message,setMessage]=useState("");
 return <><Form button={button} fail={setMessage} submit={async values=>{await save(values);setMessage("Settings saved.");}}>{children}</Form><p role="status"><Feedback text={message}/></p></>;
}
export function VenueConfiguration({venue,owner,depositAllowed,refresh}:{venue:Venue;owner:boolean;depositAllowed:boolean;refresh:()=>Promise<void>}){
 const c=venue.configuration,[uploadMessage,setUploadMessage]=useState("");
 async function save(kind:string,fields:object){await portal("configure",{kind,venue:venue.id,fields});await refresh();}
 if(!c)return <p><Copy en={"Configuration could not be loaded. Refresh this page."}/></p>;
 return <>
  <p className="profile-readiness">{c.profileComplete?"Description and address supplied.":"Profile incomplete: add a description and address before sharing it."} <Copy en={"Public visibility also requires an approved, active business and a published venue."}/></p>
  {owner&&<details><summary><Copy en={"Address, facilities and cancellation information"}/></summary>
   <SettingsForm button="Save venue information" save={f=>save("profile",{...f,facilities:f.facilities.split("\n").map(x=>x.trim()).filter(Boolean)})}>
    <label>Description<textarea name="description" maxLength={3000} defaultValue={c.description}/></label>
    <Field name="address" label="Street address" required={false} defaultValue={c.address}/>
    <Field name="area" label="Area / neighbourhood" required={false} defaultValue={c.area}/>
    <p><Copy en={"Coordinates are optional. Enter both values to locate the venue without using a map."}/></p>
    <Field name="latitude" label="Latitude" type="number" min="-90" max="90" step="0.000001" required={false} defaultValue={c.latitude===null?"":String(c.latitude)}/>
    <Field name="longitude" label="Longitude" type="number" min="-180" max="180" step="0.000001" required={false} defaultValue={c.longitude===null?"":String(c.longitude)}/>
    <label><Copy en={"Facilities (one per line)"}/><textarea name="facilities" maxLength={2400} defaultValue={c.facilities.join("\n")}/></label>
    <label><Required en={"Cancellation information"}/><textarea name="cancellationDisclosure" maxLength={3000} defaultValue={c.cancellationDisclosure}/></label>
    <p><Copy en={"This text explains the venue's terms. Existing bookings keep their recorded change deadline and service fee."}/></p>
   </SettingsForm>
  </details>}
  <details><summary>Venue gallery</summary><p><Copy en={"Photos remain private after upload. Add useful alternative text, choose an order and enable each photo to make it eligible for the published profile."}/></p>
   {owner&&<form onSubmit={async event=>{
    event.preventDefault();const fieldset=event.currentTarget.querySelector("fieldset")!;if(fieldset.disabled)return;
    const data=new FormData(event.currentTarget);data.set("venue",venue.id);data.set("kind","photo");fieldset.disabled=true;setUploadMessage("");
    try{const response=await fetch("/api/portal/media",{method:"POST",body:data});if(!response.ok)throw Error((await response.json()).error);await refresh();setUploadMessage("Photo uploaded privately. Add alternative text before enabling it.");}
    catch(error){setUploadMessage((error as Error).message);}finally{fieldset.disabled=false;}
   }}><fieldset><label><Copy en={"Venue photo (JPEG, PNG or WebP, up to 5 MiB)"}/><input name="file" type="file" accept="image/jpeg,image/png,image/webp" required/></label><button>Upload venue photo</button></fieldset></form>}
   <p role="status">{uploadMessage}</p>
   {!c.gallery.length?<p><Copy en={"No gallery photos uploaded."}/></p>:<div className="configuration-gallery">{c.gallery.map(photo=><article key={photo.id}>
    <Image unoptimized src={"/api/portal/gallery/"+photo.id} width={480} height={300} alt={photo.alt||"Private venue photo awaiting alternative text"}/>
    <p>{photo.enabled?"Enabled for published profile":"Private photo"}{photo.cover?" · Cover":""}</p>
    {owner?<SettingsForm button="Save photo" save={f=>save("gallery",{id:photo.id,alt:f.alt,position:f.position,cover:f.cover==="on",enabled:f.enabled==="on"})}>
     <Field name="alt" label="Photo alternative text" required={false} defaultValue={photo.alt}/>
     <Field name="position" label="Photo order" type="number" min="0" max="100" defaultValue={String(photo.position)}/>
     <Toggle name="cover" label="Use as cover" value={photo.cover}/><Toggle name="enabled" label="Enable public photo" value={photo.enabled}/>
    </SettingsForm>:<p>Photo order: {photo.position}</p>}
   </article>)}</div>}
  </details>
  {owner&&<details><summary><Required en={"Optional add-ons"}/></summary><p><Copy en={"Add-on prices are fixed amounts in LKR. Per-player items multiply by the reservation's player count. Existing bookings keep their selected name, quantity and price after an item changes or is retired."}/></p>
   {c.addons.map(item=><details key={item.id}><summary>{item.name} · {formatLkrMinor(item.unitMinor)} · {item.basis==="player"?"per player":"per booking"}{item.enabled?"":" · Retired"}</summary>
    <AddonEditor item={item} save={fields=>save("addon",{...fields,id:item.id})}/></details>)}
   <details><summary><Copy en={"Add an optional item"}/></summary><AddonEditor save={fields=>save("addon",fields)}/></details>
  </details>}
  {depositAllowed&&<details><summary>Deposit preference</summary><p><Copy en={"Pay-at-venue remains the collection method. This preference is recorded for discussion with the customer; Bookey takes no online deposit and does not mark it paid."}/></p>
   <SettingsForm button="Save deposit preference" save={f=>save("deposit",f.kind==="none"?{kind:"none"}:{kind:f.kind,amount:f.amount})}>
    <Choice name="kind" label="Deposit preference" options={["none","fixed","percent"]} value={c.depositKind}/>
    <Field name="amount" label="Deposit amount (LKR for fixed, percent for percentage)" required={false} defaultValue={lkrInput(c.depositValue)}/>
   </SettingsForm>
  </details>}
 </>;
}
function AddonEditor({item,save}:{item?:Configuration["addons"][number];save:(fields:object)=>Promise<void>}){
 return <SettingsForm button={item?"Save add-on":"Add optional item"} save={f=>save({...f,enabled:f.enabled==="on"})}>
  <Field name="name" label="Add-on name" defaultValue={item?.name}/>
  <label>Add-on description<textarea name="description" maxLength={1000} defaultValue={item?.description??""}/></label>
  <Field name="price" label="Add-on price (LKR)" defaultValue={item?lkrInput(item.unitMinor):""}/>
  <Choice name="basis" label="Add-on basis" options={["booking","player"]} value={item?.basis}/>
  <Field name="maxQuantity" label="Maximum add-on quantity" type="number" min="1" max="99" defaultValue={String(item?.maxQuantity??1)}/>
  <Toggle name="enabled" label="Offer add-on" value={item?.enabled??true}/>
 </SettingsForm>;
}
function authoredRanges(resource:Resource,day:number){
 return resource.hours.filter(h=>(h.sourceDay??h.day)===day&&h.day===day).map(h=>{
  const tail=resource.hours.find(x=>x.sourceDay===day&&x.day!==day);
  return {opens:h.opens.slice(0,5),closes:tail&&h.closes.startsWith("24:")?tail.closes.slice(0,5):h.closes.slice(0,5)};
 });
}
export function WeeklyHours({venue,resource,refresh}:{venue:Venue;resource:Resource;refresh:()=>Promise<void>}){
 const [day,setDay]=useState("1"),[ranges,setRanges]=useState(()=>authoredRanges(resource,1)),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 function choose(value:string){setDay(value);setMessage("");setRanges(authoredRanges(resource,Number(value)));}
 return <details><summary>Weekly hours</summary><form onSubmit={async event=>{
  event.preventDefault();if(busy)return;setBusy(true);setMessage("");
  try{await portal("configure",{kind:"hours",venue:venue.id,resource:resource.id,fields:{day:Number(day),ranges}});await refresh();setMessage("Weekly hours saved. Existing reservations are preserved.");}
  catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }}><fieldset disabled={busy}><label>Weekday<select aria-label="Weekday" value={day} onChange={event=>choose(event.target.value)}>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((label,i)=><option key={label} value={i+1}>{label}</option>)}</select></label>
  <p><Copy en={"Use multiple ranges for breaks. An end earlier than its start continues into the next day. Enter 24:00 for midnight. No ranges means closed."}/></p>
  {ranges.map((range,i)=><div className="hours-range" key={i}>
   <label>Opens, range {i+1}<input type="time" required value={range.opens} onChange={event=>setRanges(values=>values.map((x,n)=>n===i?{...x,opens:event.target.value}:x))}/></label>
   <label>Closes, range {i+1}<input required value={range.closes} pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00" onChange={event=>setRanges(values=>values.map((x,n)=>n===i?{...x,closes:event.target.value}:x))}/></label>
   <button type="button" onClick={()=>setRanges(values=>values.filter((_,n)=>n!==i))}>Remove range {i+1}</button>
  </div>)}
  <button type="button" disabled={ranges.length>=8} onClick={()=>setRanges(values=>[...values,{opens:"08:00",closes:"18:00"}])}>Add opening range</button>
  <button type="button" onClick={()=>setRanges([])}>Closed all day</button><button>Save weekly hours</button></fieldset></form><p role="status"><Feedback text={message}/></p></details>;
}

export function PriceEditor({resource,save,fail}:{resource:Resource;save:(fields:Values)=>Promise<void>;fail:(message:string)=>void}){
 const [selected,setSelected]=useState("new"),price=resource.prices[Number(selected)];
 return <details><summary>Pricing</summary>
  <label>Rate to edit<select aria-label="Rate to edit" value={selected} onChange={event=>setSelected(event.target.value)}>
   <option value="new">New rate window</option>{resource.prices.map((p,i)=><option key={i} value={i}>{p.category} · {p.startDate} · {p.from}–{p.until}</option>)}
  </select></label>
  <p><Copy en={"Editing the same category, effective dates and time window replaces that rate for future quotes. Existing bookings keep their recorded price. Overlapping windows with the same effective date and category must match the original window or use a different effective date."}/></p>
  <Form key={selected} button="Publish price" fail={fail} submit={save}>
   <Choice name="category" label="Price category" options={["base","off_peak","peak","weekend","holiday"]} value={price?.category}/>
   <Field name="hourly" label="Price per hour (LKR)" inputMode="decimal" defaultValue={price?lkrInput(price.hourly):""}/>
   <label>Hourly billing basis<select name="basis" aria-label="Hourly billing basis" defaultValue={price?.basis??"unit_hour"}><option value="unit_hour">Per unit per hour</option><option value="player_hour">Per player per hour</option></select></label>
   <p><Copy en={"The duration multiplies this rate. Per-player pricing also multiplies it by the recorded party size. The reservation still exclusively occupies the resource."}/></p>
   <Field name="start" label="Effective from" type="date" defaultValue={price?.startDate}/>
   <Field name="end" label="Through date (optional)" type="date" required={false} defaultValue={price?.throughDate??""}/>
   <Field name="from" label="Local start time" type="time" defaultValue={price?.from.slice(0,5)??"00:00"}/>
   <Field name="until" label="Local end time (24:00 for midnight)" defaultValue={price?.until.slice(0,5)??"24:00"}/>
   <Field name="holiday" label="Holiday date for a holiday price" required={false} type="date" defaultValue={price?.holiday??""}/>
  </Form>
 </details>;
}
