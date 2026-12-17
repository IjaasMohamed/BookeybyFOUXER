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
 return <section><h2><Required en="Policies"/></h2>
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
