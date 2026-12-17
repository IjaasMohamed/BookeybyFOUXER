"use client";
import {Copy,Feedback,Required} from "@/i18n/provider";
import {useFeedback} from "@/hooks/use-bookey-motion";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {account,localDate} from "@/lib/customer/client";
import {portal,Form,type Values} from "@/components/portal/forms";
import {Scores,tiers,categories,calculation,replyRule} from "./scores";
import {formatLkrMinor} from "@/lib/pricing";

type Row={revision:number;status:string;body:string;reply?:string;scores:number[];review:string;
 booking:string;venueName:string;resource?:string;start:string;eligible:boolean;demo:boolean};
type Policy={revision:number;enabled:boolean;sandbox:boolean;levels:number[];award:number;perks:{label:string;enabled:boolean}[]};
type Progress=Policy&{points:number;notice:boolean;events:{at:string;change:number;reason:string;venue:string;policy:number}[]};
type Contact={claimed:boolean;upcoming:number;past:number;venueMinor:string|null;
 visits:{name:string;phone:string;status:string;start:string;demo:boolean}[]};
type Mode="mine"|"league"|"moderation"|"deskReviews"|"customers"|"settings";
const headings={mine:"My reviews",league:"Bookey League",moderation:"Review moderation",deskReviews:"Venue reviews",customers:"Customer visits",settings:"League settings"};
const warning="Leave out contact details, booking codes, links and payment references.";
type Save=(d:object)=>Promise<void>;

function Editor({row,mode,save,fail}:{row:Row;mode:Mode;save:Save;fail:(s:string)=>void}){
 const {booking,revision,review}=row;
 const perform=(d:object)=>save({...d,revision});
 const reason=<label>Private reason<input name="reason" required minLength={3} maxLength={240}/></label>;
 if(!row.eligible)return <p><Copy en={"Visit no longer eligible. Excluded from public ratings."}/></p>;
 if(mode==="mine")return <>
  <Form button={revision?"Submit revision":"Submit review"} fail={fail} submit={v=>perform({cmd:"review",booking,body:v.body,scores:categories.map(c=>Number(v[c]))})}>
   <legend><Copy en={"Rate your visit from 1 to 5"}/></legend>
   {categories.map((name,i)=><label key={name}>{name}<select required name={name} defaultValue={row.scores?.[i]??""}>
    <option value="" disabled>Choose score</option>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>)}
   <label>Review<textarea required maxLength={600} name="body" defaultValue={row.body??""}/></label>
   <small>{warning} <Copy en={"You appear as “Verified player”. Each revision removes the previous public review until approved."}/></small>
  </Form>
  {!!revision&&row.status!=="withdrawn"&&<button onClick={()=>perform({cmd:"withdraw",booking}).catch(e=>fail(e.message))}>Withdraw review</button>}
 </>;
 if(mode==="deskReviews")return <Form button={row.reply?"Update reply":"Post reply"} fail={fail} submit={v=>perform({cmd:"reply",review,body:v.body})}>
  <label>Public reply<textarea name="body" required maxLength={400} defaultValue={row.reply??""}/></label><small>{warning}</small>
 </Form>;
 return <>
  {review&&<Form button="Save moderation" fail={fail} submit={v=>perform({cmd:"moderate",review,status:v.status,reason:v.reason})}>
   <label>Decision<select name="status" required defaultValue=""><option value="" disabled>Choose decision</option>
    {["approved","rejected","hidden"].filter(s=>s!==row.status).map(s=><option key={s}>{s}</option>)}</select></label>{reason}
  </Form>}
  <details><summary>Correct visit eligibility</summary>
   <p><Copy en={"This permanently excludes the visit from ratings and reverses any outstanding award. The original attendance and payments remain recorded."}/></p>
   <Form button="Invalidate visit" fail={fail} submit={v=>perform({cmd:"correct",review,booking,cause:v.cause,reason:v.reason})}>
    <label>Correction<select name="cause" required defaultValue=""><option disabled value="">Choose correction</option>
     <option value="invalid_completion">Incorrect completion</option><option value="cancelled">Cancelled</option><option value="no_show">No-show</option></select></label>{reason}
   </Form>
  </details>
 </>;
}

function Settings({data,save,fail}:{data:Policy;save:Save;fail:(s:string)=>void}){
 async function submit(v:Values){
  const levels=tiers.map(t=>Number(v[t]));
  if(levels[0]!==0||levels.some((n,i)=>i&&n<=levels[i-1]))throw Error("Start at zero and increase each tier threshold.");
  await save({cmd:"configure",revision:data.revision,enabled:v.enabled==="on",award:Number(v.award),levels,reason:v.reason,
   perks:tiers.map(t=>({label:v[t+"Label"],enabled:v[t+"Enabled"]==="on"}))});
 }
 return <Form key={data.revision} button="Save League settings" fail={fail} submit={submit}>
  <p>{data.sandbox?"DEMO · Fictional points only.":"Live programme disabled."} <Copy en={"Perks are descriptions only. They grant no financial or booking rights."}/></p>
  {data.sandbox&&<label><input name="enabled" type="checkbox" defaultChecked={data.enabled}/> Enable sandbox programme</label>}
  <label><Copy en={"Points per completed visit"}/><input name="award" type="number" min={1} max={10000} required defaultValue={data.award??""}/></label>
  {tiers.map((tier,i)=><div key={tier} className="tier-setting">
   <label>{tier} threshold<input name={tier} type="number" min={0} max={100000000} required readOnly={!i} defaultValue={data.levels?.[i]??(i?"":0)}/></label>
   <label>{tier} perk<input name={tier+"Label"} required maxLength={80} defaultValue={data.perks?.[i].label??""}/></label>
   <label><input name={tier+"Enabled"} type="checkbox" defaultChecked={data.perks?.[i].enabled}/> Show {tier} perk</label>
  </div>)}
  <label><Required en={"Reason for change"}/><input name="reason" required minLength={3} maxLength={240}/></label>
 </Form>;
}
function League({value:v}:{value:Progress}){
 const badge=useRef<HTMLHeadingElement>(null);
 useFeedback(badge,"tier",v.enabled&&v.notice);
 const index=v.levels?.findLastIndex(n=>n<=v.points)??0,next=v.levels?.[index+1],tier=tiers[index];
 return <>
  <p role="status">{v.notice?"Level up! You reached "+tier+".":""}</p>
  {!v.enabled?<p><Copy en={"Bookey League is currently disabled. No new points or perks are available."}/></p>:<>
   <div className="league-total"><small><Copy en={"DEMO · Fictional programme"}/></small><h3 ref={badge}>{tier}</h3><p className="league-score">{v.points} points</p>
    {next?<><progress value={v.points} max={next} aria-label={"Progress to "+tiers[index+1]}/>
     <p>{next-v.points} more points to {tiers[index+1]} at {next}.</p></>:<p>Highest tier reached.</p>}
   </div>
   <p>{v.award} <Copy en={"points per eligible completed visit. Partial venue or fee returns keep the award. A full venue return or invalid visit reverses it once."}/></p>
   <h3>Tier perks</h3><p>{v.perks[index].enabled?v.perks[index].label:"No enabled perk for this tier."}</p><p><Copy en={"No live benefits apply."}/></p>
   <ol>{tiers.map((t,i)=><li key={t}>{t} · {v.levels[i]} points</li>)}</ol>
  </>}
  <h3>Points history</h3>
  {!v.events.length&&<p><Copy en={"No points recorded yet."}/></p>}
  {v.events.map((e,i)=><article key={i}><strong>{e.change>0?"+":""}{e.change} · {e.reason.replaceAll("_"," ")}</strong>
   <p>{e.venue} · {localDate(e.at)} · Policy {e.policy}</p></article>)}
 </>;
}

function Visits({rows}:{rows:Contact[]}){
 return <>{rows.map((c,i)=><article key={i}>
  <h3>{c.claimed?"Verified account":"Unclaimed visit"} · {i+1}</h3>
  <p>{c.upcoming} upcoming · {c.past} past</p>
  {c.venueMinor!==null&&<p>Booked venue value {formatLkrMinor(c.venueMinor)}</p>}
  {c.visits.map((v,j)=><div key={j}><strong>{v.demo?"DEMO · ":""}{localDate(v.start)} · {v.status.replaceAll("_"," ")}</strong>
   {v.name?<p data-sensitive>Supplied, unverified · {v.name} · {v.phone}</p>:<p>No supplied contact</p>}</div>)}
 </article>)}</>;
}

export function Community({mode,scope,venue}:{mode:Mode;scope?:string;venue?:string}){
 const [page,go]=useState(0),[version,reload]=useState(0),[error,fail]=useState(""),[notice,tell]=useState("");
 const [data,setData]=useState<Progress|Policy|Row[]|Contact[]>();
 const paged=mode!=="league"&&mode!=="settings";
 useEffect(()=>{
  let current=true;
  const request={cmd:mode,venue,...(paged?{page}:{})};
  const pending=scope?account<typeof data>("community",scope,{request}):portal<typeof data>("community",{request});
  pending.then(value=>{if(current)setData(value);}).catch(e=>{if(current)fail(e.message);});
  return ()=>{current=false;};
 },[mode,venue,page,scope,paged,version]);
 function refresh(n=page){setData(undefined);fail("");go(n);reload(v=>v+1);}
 async function save(input:object){
  tell("");
  const fields={...input,venue};
  // Keep only a digest and operation ID for an interrupted form submission.
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([scope,fields])));
  const key=(scope?"bookey-account-":"bookey-portal-")+"review-"+Array.from(new Uint8Array(bytes)).join(".");
  const operation=sessionStorage.getItem(key)??crypto.randomUUID();
  sessionStorage.setItem(key,operation);
  const request={...fields,operation};
  try {
   if(scope)await account("community",scope,{request});else await portal("community",{request});
  } catch(e) {
   if(e instanceof TypeError)throw Error("Result unconfirmed. Submit the same form again to recover it.");
   throw e;
  }
  sessionStorage.removeItem(key);tell("Saved.");refresh();
 }
 let content:ReactNode;
 if(!data)content=error?null:<p role="status">Loading…</p>;
 else if(mode==="league")content=<League value={data as Progress}/>;
 else if(mode==="settings")content=<Settings data={data as Policy} save={save} fail={fail}/>;
 else if(Array.isArray(data))content=<>{!data.length?<p>{mode==="mine"?"No completed visits to review. Link a ticket to get started.":mode==="customers"?"No visits here yet.":"No reviews here yet."}</p>:
  mode==="customers"?<Visits rows={(data as Contact[]).slice(0,10)}/>:(data as Row[]).slice(0,10).map(row=>
   <article key={(row.booking??row.review)+row.revision}>
    <h3>{row.demo?"DEMO · ":""}{row.venueName}{row.resource&&" · "+row.resource}</h3>
    <strong>{row.start&&localDate(row.start)+" · "}{row.status}</strong>
    {row.scores&&<Scores values={row.scores}/>}
    {row.body&&<p>{row.body}</p>}{row.reply&&<blockquote>Venue reply · {row.reply}</blockquote>}
    <Editor row={row} mode={mode} save={save} fail={fail}/>
   </article>)}
   {(page>0||data.length>10)&&<div><button disabled={!page} onClick={()=>refresh(page-1)}>Previous page</button>
    <button disabled={data.length<=10} onClick={()=>refresh(page+1)}>Next page</button></div>}
  </>;
 return <section className="community" aria-label={headings[mode]}>
  <h2>{headings[mode]}</h2>
  {mode==="mine"&&<p>{calculation}</p>}
  {["moderation","deskReviews"].includes(mode)&&<p>{replyRule}</p>}
  {mode==="customers"&&<p><Copy en={"Up to five recent visits per account at this venue. Unclaimed visits stay separate. Contacts are supplied details only."}/></p>}
  <p role="status"><Feedback text={notice}/></p>
  {error&&<p role="alert"><Feedback text={error}/> <button onClick={()=>refresh()}><Required en={"Retry loading"}/></button></p>}
  {content}
  {data&&<button onClick={()=>refresh()}>Refresh {mode==="league"?headings[mode]:headings[mode].toLowerCase()}</button>}
 </section>;
}

export function CommunitySection({mode,venue}:{mode:Mode;venue?:string}){
 const [open,toggle]=useState(false);
 return <details onToggle={e=>toggle(e.currentTarget.open)}><summary>{headings[mode]}</summary>
  {open&&<Community mode={mode} venue={venue}/>}</details>;
}
