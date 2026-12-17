"use client";
import {Copy,Feedback} from "@/i18n/provider";
import Image from "next/image";
import {useEffect,useState} from "react";
import {Form,portal} from "./forms";
import {timestamp} from "./calendar-types";

type Edition={recorded_at:string;revision:number;actor:string;decision:string;body:string;alt:string;image:string};
type Preview={history:Edition[];sandbox:boolean};
export function Editor({venue}:{venue:{id:string;name:string}}){
 const [surface,choose]=useState("home");
 return <section className="editor"><h3>Venue spotlight</h3><p>DEMO · {venue.name} <Copy en={"· Fictional text only"}/></p>
  <label>Placement<select value={surface} onChange={e=>choose(e.target.value)}>
   <option value="home">Homepage</option><option value="destination">Destination</option></select></label>
  <Draft key={venue.id+surface} venue={venue.id} surface={surface}/>
 </section>;
}
function Draft({venue,surface}:{venue:string;surface:string}){
 const [data,set]=useState<Preview>(),[status,notify]=useState(""),[version,reload]=useState(0);
 useEffect(()=>{
  let active=true;
  portal<Preview>("messages",{request:{cmd:"editions",venue,surface}}).then(value=>{if(active)set(value);})
   .catch(()=>{if(active)notify("History unavailable.");});
  return ()=>{active=false;};
 },[surface,venue,version]);
 const latest=data?.history[0],revision=latest?.revision??0;
 async function save(cmd:string,fields?:object){
  try{
   set(await portal<Preview>("messages",{request:{cmd,revision,venue,surface,...fields}}));
   notify("Revision saved.");
  }catch{notify("Could not save. Check the text and venue visibility or refresh the revision.");}
 }
 return <>
  <button onClick={()=>reload(n=>n+1)}>Refresh revision</button><p role="status"><Feedback text={status}/></p>
  {data&&<>
   <p>{data.sandbox?"Sandbox publication only.":"Publication disabled."} <Copy en={"The link opens the selected venue."}/></p>
   {latest&&latest.decision!=="archive"&&<>
    <h4>DEMO · {latest.decision==="draft"?"Spotlight preview":"Published preview"}</h4>
    <Image width="320" height="180" src={latest.image} alt={latest.alt}/><p>{latest.body}</p>
    {latest.decision==="draft"&&<button disabled={!data.sandbox} onClick={()=>save("publish")}>Publish spotlight</button>}
    <button onClick={()=>save("archive")}>Archive spotlight</button>
   </>}
   <Form key={revision} button="Save spotlight draft" fail={notify} submit={f=>save("draft",{...f,image:"/images/floodlight-five.webp"})}>
    <label>Spotlight text<textarea required name="body" defaultValue={latest?.body} maxLength={350}/></label>
    <label>Image description<input required name="alt" maxLength={120} defaultValue={latest?.alt??"Floodlights above a pitch at dusk"}/></label>
   </Form>
   <details><summary>Spotlight history</summary>{data.history.map(r=><article key={r.revision}>
    Revision {r.revision} · {r.decision} · {timestamp(r.recorded_at)}<p>{r.body}</p>
    <small data-sensitive>Actor {r.actor}</small></article>)}</details>
  </>}
 </>;
}
