"use client";
import {Feedback,Copy,Required} from "@/i18n/provider";
import {useRef,useState} from "react";
import {CompanyLinks} from "@/components/public-shell";
import {portal,PortalRequestError} from "./forms";

type Assignment={venue:string;role:string};
type Member={user:string;email:string|null;phase:string;pending:string|null;revision:number;enabled:boolean;assignments:Assignment[]};
type Credentials={email:string;password:string};
type Team={id:string;venues:{id:string;name:string}[]};
const roles=[["restricted","Restricted Staff"],["scheduling","Scheduling Staff"],["manager","Manager"]];
const phases:Record<string,string>={pending:"Issuance pending",issued:"Temporary password issued",expired:"Temporary password expired",ready:"Password changed",legacy:"Existing account"};

export function StaffAccess({business}:{business:Team}){
 const [people,setPeople]=useState<Member[]|null>(null),[busy,setBusy]=useState(false);
 const [selected,select]=useState(""),[message,setMessage]=useState("");
 const [card,setCard]=useState<Credentials|null>(null);
 const disclosure=useRef<HTMLDetailsElement>(null),dismissals=useRef(0);
 const attempt=useRef<{payload:string;operation:string}|null>(null);
 const member=people?.find(item=>item.user===selected);
 async function load(){
  setPeople(await portal<Member[]>("staffList",{business:business.id}));
 }
 async function refresh(){
  setBusy(true);setCard(null);setMessage("");
  try{await load();}catch{setMessage("Staff list unavailable. Retry refresh.");}
  finally{setBusy(false);}
 }
 async function save(form:HTMLFormElement,kind:string){
  if(busy)return;
  const interaction=dismissals.current;
  const fields=new FormData(form);
  const assignments=business.venues.flatMap(v=>{
   const role=fields.get(v.id);
   return role?[{venue:v.id,role}]:[];
  });
  if(["invite","edit"].includes(kind)&&!assignments.length){setMessage("Assign at least one venue.");return;}
  const command={kind,reason:fields.get("reason"),...(member?{user:member.user,revision:member.revision}:{email:fields.get("email")}),
   ...(["edit","invite"].includes(kind)?{assignments}:{})};
  const payload=JSON.stringify(command);
  if(payload!==attempt.current?.payload)attempt.current={payload,operation:crypto.randomUUID()};
  setBusy(true);setMessage("");setCard(null);
  try{
   const response=await portal<{credentials?:Credentials}>(member?.pending?"staffRetry":"staffChange",
    {business:business.id,operation:member?.pending??attempt.current.operation,...(member?.pending?{}:{command})});
   attempt.current=null;
   const dismissed=interaction!==dismissals.current||!disclosure.current?.open;
   if(!dismissed)setCard(response.credentials??null);
   setMessage(response.credentials&&dismissed?"Handover closed. Select the staff member and reissue if needed.":response.credentials?"Copy these credentials now. They are shown once.":(["invite","reissue","retry"].includes(kind)?
     "Already issued. Reissue if the password was lost.":"Staff access saved."));
   if(!member)form.reset();
  }catch(error){
   if(error instanceof PortalRequestError&&error.status===409){
    attempt.current=null;
    if(member?.pending)select("");
    setMessage(error.message);
   }else setMessage((error instanceof Error?error.message:"Request interrupted.")+" Check the roster before retrying.");
  }finally{
   try{await load();}catch{setMessage(previous=>previous+" Staff list unavailable. Retry refresh.");}
   setBusy(false);
  }
 }
 return <details ref={disclosure} className="staff-access" onToggle={event=>{
  if(event.currentTarget.open){if(!people&&!busy)void refresh();}else{dismissals.current++;setCard(null);}
 }}>
  <summary>Staff access</summary>
  <p><Copy en={"Managers can change venue settings. Scheduling Staff can run bookings and hours. Restricted Staff have a limited calendar. Only owners handle money and staff access."}/></p>
  <button disabled={busy} onClick={()=>void refresh()}>Refresh staff</button>
  <p role="status"><Feedback text={busy?"Checking staff access…":message}/></p>
  {card&&<div className="staff-card" aria-label="Temporary credentials" role="group">
   <strong><Copy en={"Private handover · valid for seven days"}/></strong>
   <p>{card.email}</p><code>{card.password}</code>
   <p><Copy en={"Sign in at /business/login and change the temporary password."}/></p>
   <button onClick={()=>navigator.clipboard.writeText([location.origin+"/business/login",card.email,card.password].join("\n"))
    .then(()=>setMessage("Credentials copied."),()=>setMessage("Clipboard unavailable. Copy manually."))}>Copy staff credentials</button>
   <button onClick={()=>setCard(null)}>Hide credentials</button>
   <CompanyLinks/>
  </div>}
  {people&&<>
   <label>Staff member<select disabled={busy} value={selected} onChange={e=>{select(e.target.value);setCard(null);setMessage("");}}>
    <option value="">Invite staff</option>
    {people.map(person=><option key={person.user} value={person.user}>{person.email??"Existing staff · "+person.user.slice(-8)} · {person.pending?"Pending":person.enabled?"Enabled":"Disabled"}</option>)}
   </select></label>
   <form key={selected+"-"+member?.revision+"-"+member?.phase} onSubmit={event=>{
    event.preventDefault();const button=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    if(button)void save(event.currentTarget,button.value);
   }}><fieldset disabled={busy}>
    {member&&<p>{phases[member.phase]}{!member.pending&&!member.enabled?" · Disabled":""}</p>}
    {member?.pending?<button type="submit" value="retry"><Required en={"Retry issuance"}/></button>:<>
     {!member&&<label>Staff email<input type="email" name="email" maxLength={254} autoComplete="off" required/></label>}
     <fieldset><legend>Venue assignments</legend>
      {business.venues.map(v=><label key={v.id}>{v.name}<select name={v.id} defaultValue={member?.assignments.find(a=>a.venue===v.id)?.role??""}>
       <option value="">No access</option>{roles.map(([value,name])=><option key={value} value={value}>{name}</option>)}
      </select></label>)}
     </fieldset>
     <label><Required en={"Reason for change"}/><input name="reason" required maxLength={500}/></label>
     <div className="staff-buttons">
      <button type="submit" value={member?"edit":"invite"}>{member?"Save assignments":"Issue staff credentials"}</button>
      {member&&<button type="submit" value={member.enabled?"disable":"enable"}>{member.enabled?"Disable staff":"Enable staff"}</button>}
      {member?.enabled&&member.email&&<button type="submit" value="reissue">Reissue staff credentials</button>}
     </div>
    </>}
   </fieldset></form>
  </>}
 </details>;
}
