"use client";
import {useState} from "react";
import {Required} from "@/i18n/provider";
import {Form,portal} from "./forms";

type Document={kind:string;version:number;body:string;days?:number;material:boolean;history:{stage:string;actor:string;recorded:string}[]};
type Review={demo:boolean;documents:Document[]};
export function Policies(){
 const [data,show]=useState<Review>(),[error,fail]=useState("");
 async function send(request:object){
  fail("");
  try{show(await portal<Review>("privacy",{request}));}
  catch{fail("Review failed. Refresh policies and check access.");}
 }
 return <section className="policy-review"><h2><Required en="Policies"/></h2>
  <button onClick={()=>void send({cmd:"policies"})}><Required en="Review drafts"/></button>
  <p role="alert">{error}</p>
  {data&&<p lang="en">English wording and Sinhala and Tamil translations await human review. {data.demo?"DEMO · Fictional approvals only.":"Publication disabled."}</p>}
  {data?.documents.map(({kind,version,history,body,days,material})=>
   <details key={kind+version} lang="en"><summary>{kind} · v{version} · {history.at(-1)?.stage??"draft"}</summary>
    <p>{body}</p>
    {history.map(h=><p key={h.stage}>{h.stage} · {h.recorded} · {h.actor}</p>)}
    {data.demo&&history.length<2&&<button onClick={()=>void send({kind,version,cmd:history.length?"published":"approved"})}>
     {history.length?"Publish demo":"Approve demo"}</button>}
    <Form fail={fail} button="Save draft" submit={fields=>send({kind,version,cmd:"draft",body:fields.body,
     material:fields.material==="on",days:fields.days?Number(fields.days):undefined})}>
     <label>English draft<textarea required minLength={10} maxLength={4000} name="body" defaultValue={body}/></label>
     {kind==="retention"&&<label>Profile retention after settlement in days<input required name="days" min="0" max="36500" type="number" defaultValue={days??""}/></label>}
     {kind==="privacy"&&<label><input type="checkbox" name="material" defaultChecked={material}/> Material change requiring new choices</label>}
    </Form>
   </details>)}
 </section>;
}

type Case={id:string;state:string;created:string;completed?:string;reason?:string;retained_until?:string;
 history?:{seq:number;event:string;recorded:string;reason?:string}[]};
export function PrivacyQueue({people}:{people?:{role:string;user:string;email:string}[]}){
 const [rows,show]=useState<Case[]>(),[error,fail]=useState("");
 async function send(request:object){
  fail("");
  try{show(await portal<Case[]>("privacy",{request}));}
  catch{show(undefined);fail("Review unavailable. Retry or check access.");}
 }
 return <section className="privacy"><h2><Required en="Privacy requests"/></h2>
  <button onClick={()=>void send({cmd:"queue"})}><Required en="Refresh status"/></button>
  <p role="alert">{error}</p>
  {rows?.length===0&&<p lang="en">No requests in this queue.</p>}
  {rows?.map((r,i)=><article key={r.id} lang="en">
   <h3>Deletion review {i+1} · {r.state}</h3>
   <p>Requested {r.created} · {r.reason}{r.retained_until&&" · "+r.retained_until}</p>
   {r.completed?<p>Completed {r.completed}</p>:people&&<>
    <Form button="Assign support" fail={fail} submit={f=>send({cmd:"assign",id:r.id,officer:f.officer})}>
     <label>Support officer<select name="officer" required defaultValue=""><option value="">Select</option>
      {people.filter(p=>p.role==="support").map(p=><option key={p.user} value={p.user}>{p.email}</option>)}</select></label>
    </Form>
    <p>Review holds and deidentify eligible demo records. Production disabled.</p>
    <button onClick={()=>void send({cmd:"process",id:r.id})}>Review and process demo</button>
   </>}
   {r.history&&<details><summary>Review history</summary><ol>{r.history.map(e=><li key={e.seq}>{e.recorded} · {e.event} {e.reason}</li>)}</ol></details>}
  </article>)}
 </section>;
}
