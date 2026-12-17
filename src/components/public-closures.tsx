"use client";
import {Copy} from "@/i18n/provider";
import {useEffect,useState} from "react";
export type PublicClosure={resource:string;unit:string;venue:string;date:string;serverTime:string;closedNow:boolean;intervals:{start:string;end:string}[]};
const format=(value:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"}).format(new Date(value));
export function ClosureNotice({closures}:{closures:PublicClosure[]}){
 return <div className="owner-closure-notice" aria-live="polite">{closures.filter(c=>c.intervals.length>0).map(c=><p key={c.resource}>
  <strong>{c.closedNow?"Closed by owner now":Date.parse(c.intervals[0].start)>Date.parse(c.serverTime)?"Owner closure scheduled":"Closed by owner for this period"}</strong> · {c.unit} · {c.date} (Colombo)
  {c.intervals.map((s,i)=><span key={i}> · {format(s.start)}–{new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(s.end))>c.date?"24:00":format(s.end)}</span>)}
 </p>)}</div>;
}
export function DiscoveryClosures({resources}:{resources:string[]}){
 const ids=resources.join(","),[closures,setClosures]=useState<PublicClosure[]>([]),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  const units=ids.split(",").filter(Boolean);
  async function read(){
   if(!document.hidden&&units.length)try{
    const groups=Array.from({length:Math.ceil(units.length/50)},(_,i)=>units.slice(i*50,i*50+50));
    const values=await Promise.all(groups.map(async batch=>{const r=await fetch("/api/closures?"+new URLSearchParams({resources:batch.join(",")}),{cache:"no-store"});
     if(!r.ok)throw Error();return (await r.json()).closures as PublicClosure[];}));
    if(active){setClosures(values.flat());setError(false);}
   }catch{if(active)setError(true);}
   if(active)timer=setTimeout(read,8000);
  }
  void read();return ()=>{active=false;clearTimeout(timer);};
 },[ids]);
 return <><ClosureNotice closures={closures}/>{error&&<p role="status"><Copy en={"Venue closure status is temporarily unavailable. Check available times before booking."}/></p>}</>;
}
