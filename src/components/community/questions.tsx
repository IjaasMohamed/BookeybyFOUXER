"use client";
import {useState} from "react";
import {usePublicAccount,type PublicIdentity} from "../public-account";
import {account,AccountError} from "@/lib/customer/client";
import {portal,Form} from "@/components/portal/forms";
import {useWords} from "@/i18n/provider";
export type Pair={question:string;answer:string};
type Row=Pair&{status:string;revision:number;id:string;venue:string};
export function Questions({venue,pairs,accounts}:{venue:string;pairs:Pair[]|null;accounts:boolean}){
 const tr=useWords(),identity=usePublicAccount();
 return <section><h2>{tr("Questions and answers")}</h2>
 {pairs?.map(({question,answer},i)=><div key={i}><strong>{question}</strong><p>{answer}</p></div>)}
 {!pairs&&<p>{tr("Questions unavailable")}</p>}
 {accounts&&identity&&(identity.scope?<QuestionDraft key={identity.scope} identity={identity} venue={venue}/>:<p><a href="/account">{tr("Sign in to ask a question.")}</a></p>)}
 </section>;
}
function QuestionDraft({venue,identity}:{venue:string;identity:PublicIdentity}){
 const tr=useWords(),[status,show]=useState("");
 return <><p>{tr("Verified accounts only. Omit names and contact details. Questions and answers require review.")}</p>
 <Form button={tr("Submit question")} fail={message=>{if(identity.current())show(message);}} submit={async v=>{
  if(!identity.current()||!v.body.trim())return;
  try{await account("community",identity.scope,{request:{cmd:"ask",venue,body:v.body}});}
  catch(e){
   if(e instanceof AccountError&&e.denied)identity.invalidate();
   else throw e;
   return;
  }
  if(identity.current())show(tr("Submitted for review."));
 }}><label>{tr("Ask the venue")}<textarea name="body" maxLength={240} required/></label></Form>
 <p role="status">{status}</p></>;
}
export function QuestionDesk({venue}:{venue?:string}){
 const [page,setPage]=useState(0),[rows,set]=useState<Row[]>(),[status,show]=useState("");
 async function load(n:number){
  try{set(await portal<Row[]>("community",{request:{cmd:venue?"inbox":"queue",venue,page:n}}));setPage(n);show("");}
  catch(e){show((e as Error).message);}
 }
 return <section lang="en"><h3>Venue questions</h3>
 <button onClick={()=>void load(0)}>Refresh questions</button>
 {rows?.length===0&&<p>No questions on this page.</p>}
 {rows?.map(({question,answer,id,revision,status,venue:location})=><article key={id+revision}>
 <p>{location} · {status}</p><strong>{question}</strong><p>{answer}</p>
 <Form button={venue?"Send for review":"Record decision"} fail={show} submit={async v=>{
  await portal("community",{request:venue?{cmd:"answer",venue,id,revision,body:v.body}:{cmd:"decide",id,revision,decision:v.decision,reason:v.reason}});
  await load(page);
 }}>{venue?<label>Public answer without names or contact details<textarea name="body" required maxLength={400}/></label>:<>
 <label>Decision<select name="decision"><option value="hidden">Hide</option>{answer&&<option value="approved">Approve after checking both texts for personal information</option>}</select></label>
 <label>Reason<input name="reason" minLength={3} maxLength={240} required/></label></>}</Form></article>)}
 {!!page&&<button onClick={()=>void load(page-1)}>Earlier page</button>}{rows?.length===50&&<button onClick={()=>void load(page+1)}>More questions</button>}
 <p role="status">{status}</p></section>;
}
