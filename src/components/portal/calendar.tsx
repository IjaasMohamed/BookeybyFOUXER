"use client";
import {Copy,useWords,Required} from "@/i18n/provider";
import {useCallback,useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from "react";
import {useFeedback} from "@/hooks/use-bookey-motion";
import type {Venue} from "./venues";
import {Choice,Field,Form,portal,PortalRequestError,type Values} from "./forms";
import {BookingDrawer} from "./booking-drawer";
import {OwnerBooking,type BookingSeed} from "./owner-booking";
import {OwnerClosure} from "./owner-closure";
import {useOwnerRequests,type OwnerResult} from "./owner-requests";
import {cash,closureLabel,civilDay,civilMonth,dayFormat,intervalLabel,type CalendarRow,type Interval,type Metrics,type Month,type Schedule} from "./calendar-types";

function Figures({metrics,month=false}:{metrics:Metrics;month?:boolean}){
 const tr=useWords();
 const total=useRef<HTMLSpanElement>(null);
 useFeedback(total,"counter",String(metrics.bookingCount));
 return <><dl className="calendar-figures">
  <div><dt>{tr(month?"Distinct bookings":"Bookings intersecting day")}</dt><dd aria-live="polite" aria-atomic="true"><span className="feedback-value" ref={total}>{metrics.bookingCount}</span></dd></div>
  <div><dt><Required en={"Booked occupancy"}/></dt><dd>{metrics.occupancy===null?"Unavailable":metrics.occupancy+"%"}<small>{metrics.bookedMinutes} / {metrics.openMinutes} resource-minutes</small></dd></div>
  <div><dt><Required en={"Booked value"}/></dt><dd>{cash(metrics.bookedMinor)}</dd></div>
  <div><dt><Required en={"Recorded collections"}/></dt><dd>{cash(metrics.collectedMinor)}</dd></div>
  <div><dt><Required en={"Recorded refunds"}/></dt><dd>{cash(metrics.refundedMinor)}</dd></div>
  <div><dt><Required en={"Net recorded"}/></dt><dd>{cash(metrics.netMinor)}</dd></div>
 </dl>{metrics.outsideOpenMinutes>0&&<p className="calendar-warning">Schedule mismatch: {metrics.outsideOpenMinutes} <Copy en={"booked minutes fall outside configured open hours. Existing reservations are preserved."}/></p>}
 <p className="calendar-caption">Closed: {metrics.closedMinutes} resource-minutes · Blocked: {metrics.blockedMinutes} resource-minutes{!month&&<> · Active holds: {metrics.holdCount} · Cancelled/expired: {metrics.historyCount}</>}</p></>;
}
const states=["Available","Held","Booked","In progress","Completed","Blocked","Closed"];
export function Calendar({venue,fail,actor,onAccess}:{venue:Venue;onAccess:()=>void;fail:(s:string)=>void;actor:string}){
 const tr=useWords();
 const [day,setDay]=useState(()=>dayFormat.format(new Date())),[view,setView]=useState("Day");
 const [schedule,setSchedule]=useState<Schedule|null>(null),[month,setMonth]=useState<Month|null>(null);
 const [revision,setRevision]=useState(0),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 const arrival=useRef<HTMLSpanElement>(null);
 useFeedback(arrival,"notice",notice);
 const [sound,setSound]=useState(false),[marked,setMarked]=useState<string[]>([]);
 const [selected,setSelected]=useState<string|null>(null),[available,setAvailable]=useState("");
 const [ownerSeed,setOwnerSeed]=useState<BookingSeed|null>(null),[closing,setClosing]=useState(false);
 const focusPlan=useRef<{booking:string|null;fallback:boolean}|null>(null),lastFocused=useRef<HTMLElement|null>(null);
 const received=useRef(0),cursor=useRef<string|null>(null),audio=useRef<AudioContext|null>(null);
 const fallbackFocus=useRef<HTMLButtonElement|null>(null),returnFocus=useRef<HTMLButtonElement|null>(null),timeline=useRef<HTMLDivElement|null>(null),scrolled=useRef("");
 const pending=useRef<{payload:string;key:string}|null>(null);
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    if(view==="Month"){
     const data=await portal<Month>("calendarMonth",{venue:venue.id,observe:true,revision:venue.revision??0,month:day.slice(0,7)+"-01"});
     if(active){setMonth(data);setLoading(false);}
    }else{
     const data=await portal<Schedule>("calendar",{venue:venue.id,observe:true,revision:venue.revision??0,day,days:view==="Day"?1:7,after:cursor.current});
     if(active){
      setSchedule(data);setLoading(false);cursor.current=data.cursor;
      if(data.count>0){
       received.current+=data.count;setNotice(received.current+" new booking"+(received.current===1?"":"s")+" received");
       if(sound&&audio.current){const ctx=audio.current,osc=ctx.createOscillator(),level=ctx.createGain();level.gain.value=.05;
        osc.connect(level);level.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.12);}
      }
     }
    }
   }catch(error){if(active){if(error instanceof PortalRequestError&&[401,403].includes(error.status)){onAccess();return;}setSchedule(null);setMonth(null);setLoading(false);fail((error as Error).message);}}
   if(active)timer=setTimeout(load,4000);
  }
  void load();return ()=>{active=false;clearTimeout(timer);};
 },[day,view,revision,venue.id,venue.revision,sound,fail,onAccess]);
 useEffect(()=>()=>{void audio.current?.close();},[]);
 useEffect(()=>{
  if(view!=="Day"||!schedule||!timeline.current||scrolled.current===day)return;
  timeline.current.scrollLeft=8*90;scrolled.current=day;
 },[schedule,view,day]);
 const refresh=()=>setRevision(n=>n+1);
 async function write(kind:string,fields:Record<string,unknown>){
  const payload=JSON.stringify({venue:venue.id,kind,fields});
  if(pending.current?.payload!==payload)pending.current={payload,key:crypto.randomUUID()};
  await portal("desk",{venue:venue.id,operation:pending.current.key,kind,fields});pending.current=null;
  refresh();fail("Calendar updated.");
 }
 function navigate(next:string,nextView=view){
  if(next!==day||nextView!==view)scrolled.current="";
  setDay(next);setView(nextView);setLoading(true);setAvailable("");setRevision(n=>n+1);
 }
 function open(row:CalendarRow,target:HTMLButtonElement){returnFocus.current=target;setSelected(row.id);}
 function close(restore=true){focusPlan.current={booking:restore?selected:null,fallback:!restore};setSelected(null);}
 function closeOwner(){focusPlan.current={booking:null,fallback:false};setOwnerSeed(null);setClosing(false);}
 function addBooking(target:HTMLButtonElement,resource=venue.resources.find(r=>r.listed)?.id,span?:Interval){
  if(!resource){fail("Configure a listed resource before creating a booking.");return;}
  returnFocus.current=target;setOwnerSeed({resource,day,from:span?.start??null,until:span?.end??null});
 }
 const ownerSaved=useCallback((result:OwnerResult)=>{
  setOwnerSeed(null);setClosing(false);setRevision(n=>n+1);setDay(result.day);setView("Day");
  if(result.booking){setSelected(result.booking);fail("Booking recorded. Contact supplied by the venue remains unverified.");}
  else{focusPlan.current={booking:null,fallback:false};fail(result.reopened?"Selected closure reopened. Cancelled holds remain cancelled.":
   "Closure recorded. "+result.keptBookings+" bookings kept; "+result.invalidatedHolds+" holds ended. No messages or money were sent.");}
 },[fail]);
 const owner=useOwnerRequests(venue.id,actor,ownerSaved);
 useLayoutEffect(()=>{
  if(selected||ownerSeed||closing)return;
  const goal=focusPlan.current;
  if(goal){
   let target:HTMLElement|null=null;
   if(!goal.fallback){
    if(goal.booking){
     const candidates=Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-booking="'+goal.booking+'"]'));
     target=candidates.find(el=>el===returnFocus.current&&el.getClientRects().length>0)??candidates.find(el=>el.getClientRects().length>0)??null;
    }else if(returnFocus.current?.isConnected&&returnFocus.current.getClientRects().length>0)target=returnFocus.current;
   }
   target??=fallbackFocus.current;target?.focus();lastFocused.current=target;focusPlan.current=null;
  }else if(lastFocused.current&&!lastFocused.current.isConnected&&document.activeElement===document.body){
   fallbackFocus.current?.focus();lastFocused.current=fallbackFocus.current;
  }
 },[selected,ownerSeed,closing,schedule]);
 function interval(){return <><label><Required en={"Booking resource"}/><select name="resource" aria-label={tr("Booking resource")}>{venue.resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
  <Field name="start" label="Start (Colombo)" type="datetime-local"/><Field name="slots" label="Number of slots" type="number" min="1" max="48" defaultValue="1"/></>;}
 function row(r:CalendarRow,date=day){return <button className="booking-list-row" data-booking={r.id} key={r.id} onClick={event=>open(r,event.currentTarget)}>
  <span>{intervalLabel(r,date)} · {r.name}</span><strong className="calendar-state" data-state={r.display}>{tr(r.display)}</strong>
  {r.desk==="pending"&&<small>Approval pending</small>}</button>;}
 function position(span:Interval,until=span.end):CSSProperties{
  const start=Date.parse(day+"T00:00:00+05:30"),left=Math.max(0,(Date.parse(span.start)-start)/60000),right=Math.min(1440,(Date.parse(until)-start)/60000);
  return {left:left/1440*100+"%",width:Math.max(0,right-left)/1440*100+"%"};
 }
 const rows=schedule?.rows??[],dates=Array.from({length:7},(_,i)=>civilDay(day,i));
 const activeRows=rows.filter(r=>["held","confirmed","walk_in","closure"].includes(r.state));
 async function scan(f:Values){await write("check_in",{booking:f.booking.trim().replace(/^bookey:booking:/i,"")});}
 async function scanImage(file?:File){
  if(!file)return;
  type Detector=new(opts:{formats:string[]})=>{detect:(image:ImageBitmap)=>Promise<{rawValue:string}[]>};
  const detector=(globalThis as typeof globalThis & {BarcodeDetector?:Detector}).BarcodeDetector;
  if(!detector){fail("Use a QR scanner or enter the printed booking code on this device.");return;}
  if(file.size>5*1024*1024){fail("Select a QR image smaller than 5 MiB.");return;}
  try{const image=await createImageBitmap(file);try{const codes=await new detector({formats:["qr_code"]}).detect(image);
   if(codes.length!==1)throw Error("Select an image with one booking QR code.");await scan({booking:codes[0].rawValue});}finally{image.close();}}
  catch(error){fail((error as Error).message);}
 }
 return <section className="desk calendar" aria-labelledby="calendar-title">
  <header><div><p className="eyebrow"><Copy en={"Venue operations · Asia/Colombo"}/></p><h2 id="calendar-title"><Required en={"Booking calendar"}/></h2></div>
   <div className="calendar-primary-actions"><button ref={fallbackFocus} onClick={()=>navigate(dayFormat.format(new Date()),"Day")}><Required en={"Today"}/></button>
   {venue.canSchedule&&<><button disabled={owner.pending||owner.resolving} onClick={event=>addBooking(event.currentTarget)}><Required en={"Add booking"}/></button>
    <button disabled={owner.pending||owner.resolving} onClick={event=>{returnFocus.current=event.currentTarget;setClosing(true);}}><Required en={"Closed Today"}/></button></>}</div></header>
  {owner.message&&!owner.pending&&<p role="status">{owner.message}</p>}
  {owner.pending&&!ownerSeed&&!closing&&!selected&&<section className="owner-recovery" aria-labelledby="owner-recovery-title"><h3 id="owner-recovery-title">Pending owner request</h3>
   <p role="status">{owner.message}</p><p><Copy en={"Recover its completed result, or stop the pending request before reviewing fresh details. Stopping a completed request shows its result."}/></p>
   <button disabled={owner.resolving} onClick={()=>void owner.recover()}><Required en={"Check previous request"}/></button><button disabled={owner.resolving} onClick={()=>void owner.abandon().then(()=>fallbackFocus.current?.focus())}><Required en={"Stop pending request"}/></button></section>}
  <div className="calendar-toolbar"><label><Required en={"Calendar date"}/><input aria-label={tr("Calendar date")} type="date" value={day} onChange={event=>{if(event.target.value)navigate(event.target.value);}}/></label>
   <div className="desk-views" role="group" aria-label={tr("Calendar view")}>{["Month","Day","Week","List"].map(v=><button aria-pressed={v===view} key={v} onClick={()=>navigate(day,v)}>{tr(v)}</button>)}</div></div>
  <details className="calendar-guide"><summary><Required en={"How these figures are calculated"}/></summary>
   <p><Copy en={"Occupancy is confirmed and walk-in booked minutes divided by the selected venue’s configured open minutes across listed resources. No-show inventory stays reserved. Holds, cancellations and expired bookings are excluded. Overlapping opening hours count once. Closures and blocks are shown separately and do not reduce this denominator; no capacity means the ratio is unavailable."}/></p>
   <p><Copy en={"Bookings intersecting a day count on that day; a midnight booking appears on both dates. Month counts use distinct booking IDs. Full booked value belongs once to the Colombo start date. Collections and refunds belong to the Colombo date they were recorded. Booked value is not collected revenue. No future revenue is assumed."}/></p>
   <p><Copy en={"Completed requires a recorded completion after check-in. Elapsed time never verifies a visit. All times are Colombo civil time. Availability excludes active reservations and their configured buffers."}/></p></details>
  <p className="calendar-caption"><Required en={"Refreshes every 4 seconds."}/></p>
  <label className="calendar-sound"><span><input type="checkbox" checked={sound} onChange={async event=>{const enabled=event.target.checked;
   if(enabled){try{audio.current??=new AudioContext();await audio.current.resume();}catch{fail("Sound unavailable on this device");return;}}setSound(enabled);}}/> <Required en={"Sound for new bookings"}/></span></label>
  <p role="status" aria-live="polite"><span className="feedback-value" ref={arrival}>{notice}</span></p>
  {loading?<p className="calendar-loading" role="status">Loading calendar…</p>:view==="Month"?month&&<>
   <header className="month-navigation"><button aria-label={tr("Previous month")} onClick={()=>navigate(civilMonth(day,-1))}>← Previous</button>
    <h3>{new Intl.DateTimeFormat("en-GB",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month.month+"T00:00:00Z"))}</h3>
    <button aria-label={tr("Next month")} onClick={()=>navigate(civilMonth(day,1))}>Next →</button></header>
   <Figures metrics={month.totals} month/>
   <div className="month-grid" aria-label={tr("Month dates")}>{month.days.map((m,i)=><button key={m.day} className="month-day" data-day={m.day}
    style={i===0?{"--weekday":new Date(m.day+"T00:00:00Z").getUTCDay()===0?7:new Date(m.day+"T00:00:00Z").getUTCDay()} as CSSProperties:undefined}
    aria-describedby={"calendar-day-"+m.day} onClick={()=>navigate(m.day!,"Day")}>
     <span className="calendar-description">Open {m.day}. </span><span className="month-date">{new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"numeric",timeZone:"UTC"}).format(new Date(m.day+"T00:00:00Z"))}</span>
     <strong>{m.bookingCount} bookings</strong><span>{m.occupancy===null?"No open capacity":m.occupancy+"% occupied"}</span>
     <span><Required en={"Net recorded"}/><br/>{cash(m.netMinor)}</span><small>{closureLabel(m)}{(m.closedResourceCount??0)>0&&<> · {m.closedResourceCount} closed resource(s)</>}</small>
     <span className="calendar-description" id={"calendar-day-"+m.day}>{m.occupancy===null?"Occupancy unavailable":m.occupancy+"% occupancy"}; net recorded {cash(m.netMinor)}; {closureLabel(m)}.</span>
    </button>)}</div>
  </>:view==="Day"?schedule&&<>
   <h3 className="day-title">{day} · {tr("Resource timetable")}</h3><Figures metrics={schedule.metrics}/>
   <ul className="calendar-legend" aria-label={tr("Calendar states")}>{states.map(s=><li className="calendar-state" data-state={s} key={s}>{tr(s)}</li>)}</ul>
   <p className="calendar-caption"><Copy en={"Scroll the timetable to see all 24 hours. Tab to an interval and press Enter for details. Closed hours stay visible behind existing bookings."}/></p>
   <div className="timetable-scroll" tabIndex={0} role="region" aria-label={tr("Resource timetable, scroll horizontally")} ref={timeline}>
    <div className="timetable">
     <div className="time-axis" aria-hidden="true">{Array.from({length:25},(_,h)=><span key={h} style={{left:h/24*100+"%"}}>{String(h).padStart(2,"0")}:00</span>)}</div>
     {schedule.resources.map(resource=><div className="resource-track" key={resource.id}><h4>{resource.name}</h4><div className="time-track">
      {resource.available.map((span,i)=><button key={"free"+i} style={position(span)} className="time-block available" disabled={venue.canSchedule&&(owner.pending||owner.resolving)}
       onClick={event=>venue.canSchedule?addBooking(event.currentTarget,resource.id,span):setAvailable(resource.name+" · Available "+intervalLabel(span,day)+" on "+day+". This account has read-only calendar access.")}><span className="calendar-description">{resource.name} · </span><span><Required en={"Available"}/></span><span className="calendar-description"> · </span><small>{intervalLabel(span,day)}</small></button>)}
      {resource.closed.map((span,i)=><div key={"closed"+i} style={position(span)} className="time-block closed"><span><Required en={"Closed"}/></span><small>{intervalLabel(span,day)}</small></div>)}
      {activeRows.filter(r=>r.resource===resource.id).map(r=><button key={r.id} data-booking={r.id} style={position(r,r.busyEnd)} className="time-block reserved" data-state={r.display}
       onClick={event=>open(r,event.currentTarget)}>
       <span className="calendar-description">{r.name} · </span><span>{tr(r.display)}</span><span className="calendar-description"> · </span><small>{intervalLabel(r,day)}</small>{r.busyEnd!==r.end&&<small>Includes booking buffer</small>}</button>)}
     </div></div>)}
    </div>
   </div><p role="status">{available}</p>
   <details className="day-booking-list"><summary><Copy en={"All reservations and history for this day ("}/>{rows.length})</summary>
    {rows.length?rows.map(r=>row(r)):<p><Copy en={"No reservations. Configured open intervals remain available."}/></p>}</details>
  </>:view==="List"?<div><h3>Seven-day booking list</h3>{rows.length===0&&<p>No reservations.</p>}{rows.map(r=><div key={r.id}><small>{dayFormat.format(new Date(r.start))}</small>{row(r,dayFormat.format(new Date(r.start)))}</div>)}</div>:
   <div className="desk-week">{dates.map(d=><div key={d}><h3>{d}</h3>{rows.filter(r=>dayFormat.format(new Date(r.start))<=d&&dayFormat.format(new Date(Date.parse(r.end)-1))>=d).map(r=>row(r,d))}
    {!rows.some(r=>dayFormat.format(new Date(r.start))<=d&&dayFormat.format(new Date(Date.parse(r.end)-1))>=d)&&<p>No reservations.</p>}</div>)}</div>}
  {venue.canSchedule&&<div className="desk-tools"><details><summary><Copy en={"Walk-in or blocked slots"}/></summary><Form button="Reserve interval" fail={fail} submit={f=>write(f.kind,f)}>
   <Choice name="kind" label="Reservation type" options={["walk_in","block"]}/>{interval()}</Form></details>
   <details><summary><Copy en={"Bulk closure or close a day"}/></summary><Form button="Close selected resources" fail={fail} submit={f=>write("bulk_close",{...f,resources:marked})}>
    {venue.resources.map(r=><label key={r.id}><span><input type="checkbox" checked={marked.includes(r.id)} onChange={event=>setMarked(event.target.checked?[...marked,r.id]:marked.filter(id=>id!==r.id))}/> {r.name}</span></label>)}
    <Field name="start" label="Closure begins (Colombo)" type="datetime-local" defaultValue={day+"T00:00"}/><Field name="end" label="Closure ends (Colombo)" type="datetime-local"/><Field name="reason" label="Closure reason"/></Form></details>
   <details><summary><Copy en={"Scan or enter booking code"}/></summary><label>Scan QR image<input type="file" accept="image/*" capture="environment" onChange={event=>void scanImage(event.target.files?.[0])}/></label>
    <Form button="Check in by code" fail={fail} submit={scan}><Field name="booking" label="Booking code or QR scanner input" autoComplete="off"/></Form></details></div>}
  {ownerSeed&&<OwnerBooking venue={venue} seed={ownerSeed} close={closeOwner} write={owner.write} saved={ownerSaved} pending={owner.pending} recover={owner.recover} abandon={owner.abandon} resolving={owner.resolving} recoveryMessage={owner.message}/>}
  {closing&&<OwnerClosure venue={venue.id} close={closeOwner} write={owner.write} saved={ownerSaved} pending={owner.pending} recover={owner.recover} abandon={owner.abandon} resolving={owner.resolving} recoveryMessage={owner.message}
   reviewBooking={booking=>{setClosing(false);setSelected(booking);}}/>}
  {selected&&<BookingDrawer actor={actor} onAccess={onAccess} key={selected} booking={selected} venue={venue} revision={revision} close={close} write={write} refresh={refresh} fail={fail}/>}
 </section>;
}

