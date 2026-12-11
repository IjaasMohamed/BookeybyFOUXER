"use client";
import {useEffect,useRef,useState} from "react";
import type {Venue} from "./venues";
import {Choice,Field,Form,portal,type Values} from "./forms";
import {PaymentRecord} from "./payment-record";
import type {Payment} from "@/lib/booking/client";

const dayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"});
const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"});
type Row={id:string;resource:string;name:string;start:string;end:string;state:string;desk:string|null;note:string|null;reason:string|null;payment:Payment;canRecordPayment:boolean;canRecordCollection:boolean;canRecordRefund:boolean;demo:boolean};
type Schedule={rows:Row[];cursor:string;count:number};
export function Calendar({venue,fail}:{venue:Venue;fail:(s:string)=>void}){
  const [day,setDay]=useState(()=>dayFormat.format(new Date())),[view,setView]=useState("Day");
  const [rows,setRows]=useState<Row[]>([]),[revision,setRevision]=useState(0),[notice,setNotice]=useState("");
  const [sound,setSound]=useState(false);
  const received=useRef(0);
  const cursor=useRef<string|null>(null),audio=useRef<AudioContext|null>(null);
  const [marked,setMarked]=useState<string[]>([]);
  useEffect(()=>{
    let mounted=true,timer:ReturnType<typeof setTimeout>;
    async function load(){
      try {
        const result=await portal<Schedule>("calendar",{venue:venue.id,day,days:view==="Day"?1:7,after:cursor.current});
        if(!mounted)return;
        cursor.current=result.cursor;setRows(result.rows);
        if(result.count>0){
          received.current+=result.count;
          setNotice(received.current+" new booking"+(received.current===1?"":"s")+" received");
          if(sound&&audio.current){
            const ctx=audio.current,osc=ctx.createOscillator(),level=ctx.createGain();level.gain.value=.05;
            osc.connect(level);level.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.12);
          }
        }
      } catch(e){if(mounted)fail((e as Error).message);}
      if(mounted)timer=setTimeout(load,4000);
    }
    void load();return ()=>{mounted=false;clearTimeout(timer);};
  },[day,view,revision,venue.id,sound,fail]);
  useEffect(()=>()=>{void audio.current?.close();},[]);
  const refresh=()=>setRevision(n=>n+1);
  async function write(kind:string,fields:Record<string,unknown>){
    await portal("desk",{venue:venue.id,operation:crypto.randomUUID(),kind,fields});refresh();fail("Calendar updated.");
  }
  function interval(){return <><label>Booking resource<select name="resource" aria-label="Booking resource">{venue.resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <Field name="start" label="Start (Colombo)" type="datetime-local"/><Field name="slots" label="Number of slots" type="number" min="1" max="48" defaultValue="1"/></>;}
  function row(r:Row){return <details key={r.id}><summary>{clock.format(new Date(r.start))}–{clock.format(new Date(r.end))} · {r.name} · {r.desk??r.state}</summary>
    <p>Booking code <code>{r.id}</code></p>{r.note&&<p>Note · {r.note}</p>}{r.reason&&<p>Reason · {r.reason}</p>}
    {venue.canSchedule&&<>{r.desk==="pending"&&<button onClick={()=>write("approve",{booking:r.id}).catch(e=>fail(e.message))}>Approve booking</button>}
    {["walk_in","confirmed"].includes(r.state)&&!["checked_in","no_show","completed"].includes(r.desk??"")&&<><button onClick={()=>write("check_in",{booking:r.id}).catch(e=>fail(e.message))}>Check in booking</button>
    <button onClick={()=>write("no_show",{booking:r.id}).catch(e=>fail(e.message))}>Mark no-show</button><Form button="Move booking" fail={fail} submit={f=>write("move",{...f,booking:r.id})}>{interval()}</Form></>}
    <Form button="Save note" fail={fail} submit={f=>write("note",{...f,booking:r.id})}><Field name="note" label="Staff note" defaultValue={r.note??""} required={false}/></Form>
    {["held","confirmed","walk_in","closure"].includes(r.state)&&!["checked_in","no_show","completed"].includes(r.desk??"")&&<Form button={r.state==="closure"?"Unblock interval":r.desk==="pending"?"Decline booking":"Cancel booking"} fail={fail}
      submit={f=>write(r.state==="closure"?"unblock":r.desk==="pending"?"decline":"cancel",{...f,booking:r.id})}><Field name="reason" label="Reason for change"/></Form>}</>}
    {r.canRecordPayment&&["confirmed","walk_in","cancelled"].includes(r.state)&&<PaymentRecord venue={venue.id} booking={r.id} payment={r.payment} demo={r.demo} canCollect={r.canRecordCollection} canRefund={r.canRecordRefund} refresh={refresh} fail={fail}/>}
    <Form button="Submit dispute" fail={fail} submit={async f=>{await portal("dispute",{booking:r.id,...f});fail("Dispute opened.");}}><Field name="reason" label="Dispute reason"/></Form>
    </details>;}
  const dates=Array.from({length:view==="Day"?1:7},(_,i)=>{
    // These are civil-date labels. PostgreSQL constructs the actual Colombo instants.
    const d=new Date(day+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);
  });
  async function scan(f:Values){
    const id=f.booking.trim().replace(/^bookey:booking:/i,"");await write("check_in",{booking:id});
  }
  async function scanImage(file?:File){
    if(!file)return;
    type Detector=new(opts:{formats:string[]})=>{detect:(image:ImageBitmap)=>Promise<{rawValue:string}[]>};
    const detector=(globalThis as typeof globalThis & {BarcodeDetector?:Detector}).BarcodeDetector;
    if(!detector){fail("Use a QR scanner or enter the printed booking code on this device.");return;}
    if(file.size>5*1024*1024){fail("Select a QR image smaller than 5 MiB.");return;}
    try{
      const image=await createImageBitmap(file);
      try{const codes=await new detector({formats:["qr_code"]}).detect(image);
        if(codes.length!==1)throw Error("Select an image with one booking QR code.");
        await scan({booking:codes[0].rawValue});
      }finally{image.close();}
    }catch(e){fail((e as Error).message);}
  }
  return <section className="desk"><h2>Booking calendar</h2>
    <label>Calendar date<input aria-label="Calendar date" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/></label>
    <div className="desk-views" role="group" aria-label="Calendar view">{["Day","Week","List"].map(v=><button aria-pressed={v===view} key={v} onClick={()=>setView(v)}>{v}</button>)}</div>
    <label><span><input type="checkbox" checked={sound} onChange={async e=>{const enabled=e.target.checked;
      if(enabled){try{audio.current??=new AudioContext();await audio.current.resume();}catch{fail("Sound unavailable on this device");return;}}setSound(enabled);}}/> Sound for new bookings</span></label>
    <p role="status" aria-live="polite">{notice}</p>
    {view==="List"?<div><h3>Seven-day booking list</h3>{rows.length===0&&<p>No reservations.</p>}{rows.map(r=><div key={r.id}><small>{dayFormat.format(new Date(r.start))}</small>{row(r)}</div>)}</div>:
    <div className={view==="Week"?"desk-week":""}>{dates.map(d=><div key={d}><h3>{d}</h3>
    {rows.filter(r=>dayFormat.format(new Date(r.start))<=d && dayFormat.format(new Date(Date.parse(r.end)-1))>=d).map(row)}
    {!rows.some(r=>dayFormat.format(new Date(r.start))<=d && dayFormat.format(new Date(Date.parse(r.end)-1))>=d)&&<p>No reservations.</p>}</div>)}</div>}
    {venue.canSchedule&&<><details><summary>Walk-in or blocked slots</summary><Form button="Reserve interval" fail={fail} submit={f=>write(f.kind,f)}>
      <Choice name="kind" label="Reservation type" options={["walk_in","block"]}/>{interval()}</Form></details>
    <details><summary>Bulk closure or close a day</summary><Form button="Close selected resources" fail={fail} submit={f=>write("bulk_close",{...f,resources:marked})}>
      {venue.resources.map(r=><label key={r.id}><span><input type="checkbox" checked={marked.includes(r.id)} onChange={e=>setMarked(e.target.checked?[...marked,r.id]:marked.filter(id=>id!==r.id))}/> {r.name}</span></label>)}
      <Field name="start" label="Closure begins (Colombo)" type="datetime-local" defaultValue={day+"T00:00"}/><Field name="end" label="Closure ends (Colombo)" type="datetime-local"/>
      <Field name="reason" label="Closure reason"/></Form></details>
    <details><summary>Scan or enter booking code</summary><label>Scan QR image<input type="file" accept="image/*" capture="environment" onChange={e=>void scanImage(e.target.files?.[0])}/></label><Form button="Check in by code" fail={fail} submit={scan}>
      <Field name="booking" label="Booking code or QR scanner input" autoComplete="off"/></Form></details></>}
  </section>;
}

