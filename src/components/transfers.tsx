"use client";
import {useRef,useState} from "react";
import {money,type Access} from "@/lib/booking/client";
import {Field,Form,Choice,portal} from "./portal/forms";

type DocumentRow={id:string;status:string};
type Desk={shares:{seat:number;requested:number;received:number}[]|null;files:DocumentRow[];entries:{id:string;amount:number;seat:number}[]};
async function transfer(booking:string,cmd:string,access:Record<string,string>,file?:string,data?:File){
 const response=await fetch("/api/receipts",{method:"POST",headers:{...access,"x-command":cmd,"x-booking":booking,...(file?{"x-file":file}:{})},body:data});
 if(!response.ok)throw Error("Private receipt unavailable. Check the booking, file and session.");
 if(file){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(await response.blob());a.download="bookey-transfer.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  return [];
 }
 return await response.json() as DocumentRow[];
}
export function Transfer({access}:{access:Access}){
 const [docs,set]=useState<DocumentRow[]>(),[message,notify]=useState("");
 const input=useRef<HTMLInputElement>(null);
 const headers:Record<string,string>="scope" in access?{"X-Account-Scope":access.scope}:{Authorization:"Bearer "+access.token};
 const load=async()=>set(await transfer(access.id,"files",headers));
 return <details><summary>Private transfer receipt</summary>
 <p>Only submit proof of a transfer already arranged with the venue. A document does not record payment. No bank verification or malware scan.</p>
 <Form button="Submit receipt" fail={notify} submit={async()=>{
  const file=input.current?.files?.[0];
  if(!file||file.size>2097152||file.type!=="image/png")throw Error("Select a supported PNG file.");
  const op=await retryKey("bookey-operation-file-"+access.id,await file.arrayBuffer());
  await transfer(access.id,"submit",{...headers,"Idempotency-Key":op},undefined,file);
  await load();notify("Submitted for manual review.");
 }}>
  <label>Receipt PNG · RGB or RGBA without metadata, up to 2 MiB<input type="file" ref={input} accept="image/png" required data-sensitive/></label>
 </Form>
 <button onClick={()=>load().catch(()=>notify("No access to receipts."))}>Refresh receipts</button>
 {docs?.map(d=><p key={d.id}>Transfer · {d.status} {["submitted","pending","accepted"].includes(d.status)&&
  <button onClick={()=>transfer(access.id,"file",headers,d.id).catch(()=>notify("Download unavailable."))}>Download private proof</button>}</p>)}
 <p role="status">{message}</p></details>;
}
async function retryKey(key:string,bytes:ArrayBuffer){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).join("-");
 const last=JSON.parse(sessionStorage.getItem(key)??"null");
 if(last?.hash===hash)return last.op as string;
 const op=crypto.randomUUID();sessionStorage.setItem(key,JSON.stringify({hash,op}));return op;
}
async function write(actor:string,data:{cmd:string;venue:string;booking?:string}&Record<string,unknown>){
 const key="bookey-payment-extra-"+actor+"-"+data.venue+"-"+(data.booking??"offer");
 const op=await retryKey(key,new TextEncoder().encode(JSON.stringify(data)).buffer);
 const result=await portal<{version?:number}>("extras",{expected:actor,request:{...data,op}});
 sessionStorage.removeItem(key);return result;
}
export function OfferEditor({actor,venue}:{actor:string;venue:string}){
 const [message,notify]=useState("");
 return <details><summary>Venue voucher</summary>
 <p>One code for one unit and week. Only the venue base is discounted. Full cancellation or timeout restores a use. No stacking or moves. Reusing a code changes future quotes.</p>
 <Form button="Save voucher" fail={notify} submit={async v=>{
  const r=await write(actor,{...v,cmd:"configure",venue,enabled:v.enabled==="on"});
  notify("Voucher version "+r.version+" saved.");
 }}>
  <Field name="code" type="password" label="Private voucher code" required/>
  <Field name="from" type="datetime-local" label="Valid from (Colombo)" required/>
  <Field name="until" type="datetime-local" label="Valid until (Colombo)" required/>
  <Choice name="basis" label="Discount basis" options={["fixed","percent"]}/>
  <Field name="amount" label="Discount in LKR or percent" required/>
  <Field name="cap" label="Maximum discount (LKR)" required/>
  <Field name="minimum" label="Minimum base (LKR)" required/>
  <Field name="uses" type="number" min="1" max="100000" label="Total redemptions" required/>
  <label><input type="checkbox" name="enabled"/> Enable voucher</label>
 </Form><p role="status">{message}</p></details>;
}
export function TransferDesk({actor,venue,booking,owner,refresh,refund,collect}:{refund:boolean;collect:boolean;actor:string;venue:string;booking:string;owner:boolean;refresh:()=>void}){
 const [info,set]=useState<Desk>(),[status,notify]=useState("");
 async function load(){set(await portal<Desk>("extras",{expected:actor,request:{cmd:"desk",venue,booking}}));}
 async function apply(cmd:string,fields:object){
  await write(actor,{cmd,venue,booking,...fields});refresh();await load();notify("Offline record updated. No funds moved.");
 }
 const fields=<>
  <label>Share number<input type="number" name="seat" defaultValue={1} min={1} max={info?.shares?.length??1} required/></label>
  <Field name="amount" label={refund?"Actual returned (LKR)":"Actual received (LKR)"} required/><Field name="reference" label="Offline reference" required/>
 </>;
 return <details><summary>Contributions and transfer review</summary>
 {refund&&<p>Record a refund only against the share that paid for this booking.</p>}
 <button onClick={()=>load().catch(()=>notify("Access unavailable."))}>Load offline records</button>
 {info&&<>
 {info.shares?.map(s=><p key={s.seat}>Share {s.seat} · requested {money(s.requested)} · recorded {money(s.received)}</p>)}
 {info.shares&&owner&&(refund||collect)&&<Form button={refund?"Record contribution refund already returned":"Record contribution"} fail={notify} submit={f=>apply(refund?"refund":"pay",f)}>
  {fields}<Choice label="Offline method" name="method" options={["cash","bank_transfer","other"]}/>
 </Form>}
 {info.files.map(doc=><section key={doc.id}><h4>Transfer · {doc.status}</h4>
 {["submitted","pending","accepted"].includes(doc.status)&&<button onClick={()=>transfer(booking,"file",{"x-actor":actor,"x-venue":venue},doc.id).catch(()=>notify("Download unavailable."))}>Download private proof</button>}
 {owner&&collect&&["submitted","pending"].includes(doc.status)&&<>
  {doc.status==="submitted"?<button onClick={()=>apply("review",{file:doc.id}).catch(()=>notify("Check review status."))}>Start review</button>:
   <Form button="Record verified offline transfer" fail={notify} submit={f=>apply("accept",{file:doc.id,...f})}>{fields}</Form>}
  <button onClick={()=>apply("reject",{file:doc.id}).catch(()=>notify("Check review status."))}>Reject proof</button>
 </>}</section>)}
 {owner&&info.entries.map(row=><Form key={row.id} button={"Reverse "+money(row.amount)} fail={notify} submit={f=>apply("reverse",{...f,entry:row.id})}>
  <p>Share {row.seat} · correct an erroneous record only. This does not issue a refund.</p>
  <Field name="reference" label="Correction reason" required/>
 </Form>)}
 </>}<p role="status">{status}</p></details>;
}
