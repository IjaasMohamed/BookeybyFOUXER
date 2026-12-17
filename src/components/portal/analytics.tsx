"use client";
import {Copy,Feedback} from "@/i18n/provider";
import {useState} from "react";
import type {Venue} from "./venues";
import type {Business} from "./forms";
import {civilDay,dayFormat} from "./calendar-types";
import sports from "@/data/sports.json";
import type {Report,Section,Place} from "@/lib/analytics/report";

type Props={venue?:Venue;businesses?:Pick<Business,"name"|"id">[];finance?:boolean};
type Filter={venue?:string;resource?:string;sport?:string;business?:string;from:string;to:string;page:number};
function Trend({section:s}:{section:Section}){
 const [field,pick]=useState(2);
 const values=s.rows.map(row=>Number(row[field].replace("−","-").replace("LKR ","").replaceAll(",","")));
 const scale=Math.max(1,...values.map(Math.abs));
 return <><label>Daily measure<select value={field} onChange={e=>pick(Number(e.target.value))}>
  {s.head.map((h,i)=>i>=2&&<option key={h} value={i}>{h}</option>)}</select></label>
  <div className="trend">{s.rows.map(([day,...rest],i)=><div key={day}>
   <span>{day}</span><span className="track"><span style={{width:Math.abs(values[i])*100/scale+"%"}}/></span>
   <strong>{rest[field-1]}</strong></div>)}</div>
 </>;
}
function Places({places}:{places:Place[]}){
 const known=places.filter(p=>p.latitude!==null&&p.longitude!==null);
 if(!known.length)return <p><Copy en={"Coordinates unavailable for this selection."}/></p>;
 const xs=known.map(p=>p.longitude!),ys=known.map(p=>p.latitude!);
 const left=Math.min(...xs),top=Math.max(...ys);
 const span=Math.max(Math.max(...xs)-left,(top-Math.min(...ys))*2,0.01);
 return <><p><Copy en={"North up · supplied coordinates only. Numbers match table rows. Identical locations can overlap."}/></p>
  <svg className="places" role="img" aria-label="Venue positions by longitude and latitude" viewBox="0 0 400 210">
   {places.map((p,i)=>p.latitude!==null&&p.longitude!==null&&
    <g key={i} transform={"translate("+(24+352*(p.longitude-left)/span)+" "+(16+352*(top-p.latitude)/span)+")"}>
     <circle r="12" fill="var(--accent)"/><text y="5" textAnchor="middle" fill="var(--on-accent)">{i+1}</text>
    </g>)}
  </svg></>;
}
function Table({section:s}:{section:Section}){
 return <div className="data-scroll" tabIndex={0} role="region" aria-label={s.title+" table"}>
  <table className={s.title==="Period comparison"?"comparison":undefined}><thead><tr>{s.head.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
   <tbody>{s.rows.map((row,i)=><tr key={i}><th scope="row">{s.kind==="map"&&(i+1)+". "}{row[0]}</th>
    {row.slice(1).map((v,j)=><td key={j}><span className="cell-label" aria-hidden="true">{s.head[j+1]}</span>{v}</td>)}</tr>)}</tbody></table>
 </div>;
}
function Heat({section:s}:{section:Section}){
 const dates=[...new Set(s.rows.map(row=>row[0]))];
 const [day,select]=useState(dates[0]);
 const rows=s.rows.filter(row=>row[0]===day);
 return <><p><Copy en={"Reserved / open resource-minutes · Colombo time. A dash means no capacity. Values over 100% include bookings outside current hours."}/></p>
  <label>Heatmap day<select value={day} onChange={e=>select(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label>
  <div className="heat">{rows.map(([,h,value])=>{
   const n=parseFloat(value);
   return <div key={h} className={n>0?"occupied":""} style={{borderTopColor:Number.isFinite(n)?
    "color-mix(in srgb,var(--accent) "+Math.min(100,n)+"%,var(--surface))":undefined}}>
    {h}<strong>{Number.isFinite(n)?value:"—"}</strong></div>;
  })}</div>
  <details><summary>Hourly minutes</summary><Table section={{...s,rows}}/></details></>;
}

function Dashboard({venue,businesses,finance}:Props){
 const today=dayFormat.format(new Date());
 const [filters,update]=useState<Filter>({from:civilDay(today,-6),to:today,venue:venue?.id,page:0});
 const [report,show]=useState<Report>(),[error,fail]=useState(""),[busy,wait]=useState(false);
 const resources=venue?.resources??[];
 function change(fields:Partial<Filter>){update({...filters,page:0,...fields});show(undefined);fail("");}
 async function load(format?:"csv"|"pdf",params=filters){
  wait(true);fail("");
  try{
   const r=await fetch("/api/portal",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
    body:JSON.stringify({action:"analytics",...params,format})});
   if(!r.ok)throw Error(r.status===403?"Access changed. Reopen your workspace.":r.status===422?"Choose 1 to 31 consecutive dates.":"Report unavailable. Retry.");
   if(!format){show(await r.json());update(params);return;}
   const link=document.createElement("a");
   link.href=URL.createObjectURL(await r.blob());link.download="bookey-"+filters.from+"-"+filters.to+"."+format;
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }catch(e){show(undefined);fail(e instanceof TypeError?"Refresh failed. Check your connection and retry.":(e as Error).message);}
  finally{wait(false);}
 }
 return <section className="analytics" aria-label="Analytics report">
  <h2>{venue?"Venue performance":finance?"Invoice collections":"Platform performance"}</h2>
  <form onSubmit={e=>{e.preventDefault();void load();}}>
   <fieldset disabled={busy}>
    <label>From date<input type="date" required value={filters.from} onChange={e=>change({from:e.target.value})}/></label>
    <label>Through date<input type="date" required value={filters.to} onChange={e=>change({to:e.target.value})}/></label>
    {venue?<><label>Report sport<select value={filters.sport??""} onChange={e=>change({sport:e.target.value||undefined,resource:undefined})}>
      <option value="">All sports</option>{Object.entries(sports).filter(([id])=>resources.some(r=>r.sportId===id)).map(([id,name])=><option key={id} value={id}>{name}</option>)}
     </select></label>
     <label>Report resource<select value={filters.resource??""} onChange={e=>change({resource:e.target.value||undefined})}>
      <option value="">All resources</option>{resources.filter(r=>!filters.sport||r.sportId===filters.sport).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
     </select></label></>:<label>Report business<select value={filters.business??""} onChange={e=>change({business:e.target.value||undefined})}>
      <option value="">All businesses</option>{businesses?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    <button type="submit">{report?"Refresh report":"Run report"}</button>
   </fieldset>
  </form>
  <p><Copy en={"Up to 31 days · Asia/Colombo"}/></p>
  {error&&<p role="alert"><Feedback text={error}/></p>}
  {busy&&<p role="status">Preparing report…</p>}
  {report&&<>
   <div className="report-info">
    <strong>{report.scope}</strong><p>{report.period} · compared with {report.previous}</p>
    <p>Updated {report.stamp}<Copy en={". Balances and commitments reflect this observation."}/></p>
    <p><Copy en={"Downloads recheck access and refresh the figures."}/></p>
    <div className="report-tools">{(["csv","pdf"] as const).map(fmt=><button key={fmt} disabled={busy} onClick={()=>load(fmt)}>Download {fmt.toUpperCase()}</button>)}</div>
   </div>
   {report.insight&&<div className="observation"><h3>Observed pattern</h3><p>{report.insight}</p>
    {report.proposal&&<p><strong>Suggestion · </strong>{report.proposal}</p>}</div>}
   {report.sections.map(s=><div key={s.title} className="report-block">
    <h3>{s.title}</h3>
    {!s.rows.length?<p><Copy en={"No records in this selection."}/></p>:s.kind==="hour"?<Heat section={s}/>:<>
     {s.kind==="trend"&&<Trend section={s}/>}
     {s.kind==="map"&&<Places places={report.places??[]}/>}
     {s.kind==="mix"&&<div className="mix">{s.rows.map(row=><div key={row[0]}>{row[0]} · {row[2]}
      <span className="track"><span style={{width:row[2]==="Unavailable"?"0%":row[2]}}/></span></div>)}</div>}
     <Table section={s}/>
    </>}
    {s.kind==="map"&&(filters.page>0||report.more)&&<div className="report-tools">
     <button disabled={busy||!filters.page} onClick={()=>load(undefined,{...filters,page:filters.page-1})}>Previous venues</button>
     <button disabled={busy||!report.more} onClick={()=>load(undefined,{...filters,page:filters.page+1})}>More venues</button></div>}
   </div>)}
   <details><summary><Copy en={"How figures are calculated"}/></summary>{report.notes.map(n=><p key={n}>{n}</p>)}</details>
   {venue&&<button onClick={()=>{
    const target=document.querySelector<HTMLDetailsElement>("details.business-subscription");
    if(target){target.open=true;target.querySelector("summary")?.focus();}
   }}>View subscription invoices</button>}
  </>}
 </section>;
}
export function Analytics(props:Props){
 const [open,toggle]=useState(false);
 return <details onToggle={e=>toggle(e.currentTarget.open)}><summary>{props.finance?"Collection analytics":"Analytics"}</summary>
  {open&&<Dashboard {...props}/>}</details>;
}
