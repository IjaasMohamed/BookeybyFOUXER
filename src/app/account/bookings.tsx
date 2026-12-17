"use client";
import {Copy,Feedback,Required} from "@/i18n/provider";
import {useEffect,useState} from "react";
import {account,localDate,pendingKey} from "@/lib/customer/client";
import {bookingAction,type Booking,type Credential} from "@/lib/booking/client";
import {ManageBooking} from "../manage/manage-booking";
type Row={id:string;start:string;name:string;unit:string;desk:string|null;state:string;demo:boolean;resource:string|null};
type LinkRequest={credential:Credential;operation:string;booking:Booking};

export function Claim({scope,done}:{scope:string;done:()=>void}){
 const [pending,setPending]=useState<LinkRequest>(),[error,fail]=useState(""),[saving,setSaving]=useState(false);
 useEffect(()=>{
  let active=true;
  async function load(){
   const saved=sessionStorage.getItem(pendingKey);
   if(!saved)return;
   const {id,operation}=JSON.parse(saved);
   const credential=JSON.parse(sessionStorage.getItem("bookey-ticket-"+id)??"null");
   if(credential?.id!==id)throw Error();
   const booking=await bookingAction(credential,"ticket",crypto.randomUUID());
   if(active)setPending({credential,operation,booking});
  }
  load().catch(()=>{if(active)fail("Reopen your private ticket to try linking this booking again.");});
  return ()=>{active=false;};
 },[]);
 async function save(){
  if(!pending)return;
  setSaving(true);fail("");
  try{
   const {credential,operation}=pending;
   await account("claim",scope,{id:credential.id,operation},credential.token);
   sessionStorage.removeItem(pendingKey);setPending(undefined);done();
  }catch(e){fail((e as Error).message+" You can retry this request or keep using your guest ticket.");}
  finally{setSaving(false);}
 }
 if(!pending&&!error)return null;
 return <section className="account-panel claim">{pending&&<>
  <h2>Link this ticket?</h2><p>{pending.booking.demo?"DEMO · ":""}{pending.booking.venueName} · {pending.booking.resourceName}</p>
  <p>{localDate(pending.booking.start)} (Colombo)</p>
  <p><Copy en={"Only this account can save this ticket. The guest link will still work."}/></p>
  <button className="primary" disabled={saving} onClick={()=>void save()}><Required en={"Add this booking to my account"}/></button></>}
  <button disabled={saving} onClick={()=>{sessionStorage.removeItem(pendingKey);setPending(undefined);fail("");}}>Dismiss</button>
  {error&&<p role="alert"><Feedback text={error}/></p>}</section>;
}

type OpenBooking={id:string;scope:string};
export function History({scope,owned,open}:{scope:string;owned?:OpenBooking;open:(next?:OpenBooking)=>void}){
 const [filter,setFilter]=useState("upcoming"),[page,setPage]=useState(0);
 const [rows,setRows]=useState<Row[]>(),[error,fail]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  account<Row[]>("history",scope,{filter,page}).then(data=>{if(active)setRows(data);})
   .catch(e=>{if(active)fail(e.message);});
  return ()=>{active=false;};
 },[filter,page,scope,retry]);
 function load(next:string,n:number){setRows(undefined);fail("");setFilter(next);setPage(n);setRetry(i=>i+1);}
 if(owned)return <><button onClick={()=>{open(undefined);load(filter,page);}}>Back to bookings</button><ManageBooking owned={owned}/></>;
 return <><h2>My bookings</h2><div className="account-actions">
  {["upcoming","past","cancelled"].map(key=><button key={key} aria-pressed={key===filter} onClick={()=>load(key,0)}>{key[0].toUpperCase()+key.slice(1)}</button>)}</div>
  <p className="account-note"><Copy en={"Colombo time. Upcoming includes sessions in progress. Ended, completed and no-show visits appear under Past. Cancelled bookings stay separate."}/></p>
  {error?<p role="alert"><Feedback text={error}/> <button onClick={()=>load(filter,page)}><Required en={"Retry"}/></button></p>:!rows?<p role="status">Loading bookings…</p>:
   rows.length===0?<p>No {filter} <Copy en={"bookings on this page."}/> <a href="/search"><Required en={"Find a venue"}/></a></p>:rows.slice(0,5).map(row=>
   <article key={row.id} className="account-row"><div><small>{row.demo?"DEMO · ":""}{row.desk?.replaceAll("_"," ")??row.state} {row.state==="cancelled"&&" · cancelled"}</small>
    <h3>{row.name}</h3><p>{row.unit} · {localDate(row.start)}</p></div>
    <div className="account-actions"><button onClick={()=>open({id:row.id,scope})}><Required en={"Open ticket"}/></button>
    {row.resource?<a href={"/reserve?rebook=1&resource="+row.resource}>Rebook</a>:<span>Unavailable to rebook</span>}</div></article>)}
  {(page>0||(rows?.length??0)>5)&&<div className="account-actions"><button disabled={!page} onClick={()=>load(filter,page-1)}>Previous</button>
   Page {page+1}<button disabled={!rows||rows.length<=5} onClick={()=>load(filter,page+1)}>Next</button></div>}
 </>;
}

type Favourite={venue:string;name:string|null;resource:string|null;city:string|null;demo:boolean};
export function Favourites({scope}:{scope:string}){
 const [rows,setRows]=useState<Favourite[]>(),[error,fail]=useState("");
 useEffect(()=>{
  let active=true;
  account<Favourite[]>("favourites",scope).then(r=>{if(active)setRows(r);}).catch(e=>{if(active)fail(e.message);});
  return ()=>{active=false;};
 },[scope]);
 return <><h2><Required en={"Favourites"}/></h2>
  {error&&<p role="alert"><Feedback text={error}/></p>}{!rows&&!error&&<p role="status">Loading saved venues…</p>}
  {rows?.length===0&&<p><Copy en={"Save a venue from its profile."}/> <a href="/search"><Required en={"Explore venues"}/></a></p>}
  {rows?.map(row=><article key={row.venue} className="account-row">
   {row.resource?<a href={"/venue/"+row.resource}>{row.demo?"DEMO · ":""}{row.name} · {row.city}</a>:<span><Required en={"Venue unavailable"}/></span>}
   <button onClick={()=>account<Favourite[]>("remove",scope,{venue:row.venue}).then(setRows).catch(e=>fail(e.message))}>Remove favourite</button>
  </article>)}</>;
}
