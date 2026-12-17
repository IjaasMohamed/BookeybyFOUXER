"use client";
import {useWords} from "@/i18n/provider";
import {type Criteria} from "@/lib/find";
import {useEffect,useId,useRef,useState} from "react";
import sports from "@/data/sports.json";

type TimeProps={c:Criteria;missing:boolean};
export function PlayTime({c,missing}:TimeProps){
 const prompt=useId();
 const date=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(missing)date.current?.focus();},[missing]);
 const tr=useWords();
 return <>
  {missing&&<span role="alert" style={{gridColumn:"1 / -1"}} id={prompt}>{tr("Choose a date in Sri Lanka time.")}</span>}
  <label>{tr("Play date")}<input ref={date} className="input" name="day" type="date" defaultValue={c.day}
   aria-invalid={missing||undefined} aria-describedby={missing?prompt:undefined}/></label>
  <label>{tr("Start in Colombo")}<input className="input" name="at" type="time" defaultValue={c.at}/></label>
 </>;
}

export function Filters({c,missing}:TimeProps){
 const tr=useWords();
 const field=(key:keyof Criteria,title:string,type="number",max=10000)=><label>{tr(title)}
  <input name={key} type={type} className="input" defaultValue={c[key]} {...(type==="number"?{min:key.endsWith("Price")?0:1,max,step:key.endsWith("Price")?".01":"1",required:["players","units"].includes(key)}:{})}/></label>;
 const select=(key:keyof Criteria,title:string,options:string[])=><label>{tr(title)}
  <select name={key} className="input" defaultValue={c[key]}>{options.map(o=><option key={o} value={o}>{tr(o||"Any")}</option>)}</select></label>;
 return <details className="find-options" open={Boolean(c.km||c.at&&!c.day)}>
  <summary>{tr("Time, players and filters")}{c.day&&" · "+[c.day,c.at,c.minutes&&c.minutes+" min",c.players+" "+tr("Players")].filter(Boolean).join(" · ")}</summary>
  <div><PlayTime c={c} missing={missing}/>{field("minutes","Duration (minutes)","number",1440)}
   {field("players","Players")}{field("teams","Teams")}{field("units","Units needed","number",100)}
   {field("minPrice","Minimum LKR","number",9999999999)}{field("maxPrice","Maximum LKR","number",9999999999)}
   {field("rating","Minimum rating","number",5)}{field("facility","Facility","text")}{field("km","Within km","number",20000)}
   {select("period","Time of day",["","morning","afternoon","evening"])}
   {select("sort","Sort by",["top","price","rating","distance","popularity"])}
   {select("view","View",["list","grid","map"])}
  </div>
  {(["open","cancel","pay"] as const).map((key,i)=><label className="check" key={key}><input type="checkbox" name={key} value="1" defaultChecked={!!c[key]}/>{tr(["Open now","Cancellation window still open","Pay at venue"][i])}</label>)}
  <small>{tr("Choose a date for times, price filters, cancellation or multiple units. Prices include service fees.")}</small>
 </details>;
}
const key="bookey-recent-search";
export function Recent({c}:{c?:Criteria}){
 const [items,set]=useState<string[]>(()=>c?.sport?[c.sport]:[]);
 const tr=useWords();
 useEffect(()=>{
  try{
   const values:unknown=JSON.parse(localStorage.getItem(key)??"[]");
   const safe=Array.isArray(values)?values.filter((x):x is string=>typeof x==="string"&&Object.hasOwn(sports,x)):[];
   // Persist catalogue IDs only. Destination and facility inputs can contain personal text.
   const list=c?.sport?[...new Set([c.sport,...safe])].slice(0,4):safe;
   localStorage.setItem(key,JSON.stringify(list));queueMicrotask(()=>set(list));
  }catch{}
 },[c]);
 return <div className={c?"find-links recent":"find-links"}
  onFocus={c?e=>e.target.scrollIntoView({block:"nearest",inline:"nearest"}):undefined}>{(c||items.length>0)&&<>
 <span aria-live="polite">{tr("Recent searches")} · <span className="recent-count">{items.length}</span></span>
 <button disabled={!items.length} onClick={()=>{set([]);try{localStorage.removeItem(key);}catch{}}}>{tr("Clear searches")}</button>
 <span className="recent-sports">{items.map(id=><a key={id} href={"/search?sport="+id}>{sports[id as keyof typeof sports]}</a>)}</span></>}
 {!c&&<details><summary>{tr("Explore by sport")}</summary>{Object.entries(sports).map(([id,label])=><a key={id} href={"/search?sport="+id}>{label}</a>)}
 <a href="/search?view=map">{tr("Near me")} · {tr("map")}</a>
 <a href="/search?sort=popularity">{tr("Popular destinations and deals")}</a></details>}</div>;
}
