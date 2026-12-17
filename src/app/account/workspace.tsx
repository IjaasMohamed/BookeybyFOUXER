"use client";
import {clearSession} from "@/lib/session-boundary";
import {guestLanguage,Copy,Feedback,useWords,useLanguage,Required} from "@/i18n/provider";
import {useEffect,useRef,useState} from "react";
import {Inbox} from "@/components/messages";
import {Community} from "@/components/community/panel";
import {Trophy,Star,CalendarDays,Heart,UserRound,ShieldCheck,MessageSquareText} from "lucide-react";
import {account,AccountError,localDate,type Profile,type AccountState} from "@/lib/customer/client";
import {Form} from "@/components/portal/forms";
import {company} from "@/config/company";
import {Access} from "./access";
import {History,Favourites,Claim} from "./bookings";

function clearPrivate(){
 for(const key of Object.keys(sessionStorage))if(key.startsWith("bookey-account-"))sessionStorage.removeItem(key);
}
const sections=[["Bookings",CalendarDays],["Favourites",Heart],["Reviews",Star],["League",Trophy],["Profile",UserRound],["Security",ShieldCheck],["Privacy & updates",MessageSquareText]] as const;
function Privacy({profile,save}:{profile:Profile;save:(p:Profile)=>void}){
 const [status,setStatus]=useState("");
 const tr=useWords();
 const [request,setRequest]=useState("");
 return <><h2><Required en={"Privacy & updates"}/></h2>
  <a href="/legal">{profile.renew?tr("Review the updated policy"):tr("Policies")} · {profile.policy?"v"+profile.policy:tr("Awaiting approval")}</a>
  <p><Required en="Essential booking notices stay on. Tracking is off."/></p>
  <Form key={profile.revision} button="Save choices" fail={setStatus} submit={async f=>{
   const next=await account<Profile>("preferences",profile.scope,{policy:profile.policy,revision:profile.revision,
    updates:f.updates==="on",analytics:f.analytics==="on"});
   save(next);setStatus(tr("Choices saved"));
  }}>
   <label><input name="updates" type="checkbox" defaultChecked={profile.updates}/> <Required en="Marketing updates"/></label>
   <label><input name="analytics" type="checkbox" defaultChecked={profile.analytics}/> <Required en="Optional analytics"/></label>
  </Form><p role="status">{status}</p>
  <h3>Privacy requests</h3><div className="account-actions">
   {["Export my data","Delete my account"].map(label=><button key={label} onClick={()=>setRequest(label)}>{label}</button>)}</div>
  {request&&<p role="status">{request} <Copy en={"· Pending privacy workflow (WO-09B). No request was sent or data changed."}/> <a href={company.mailto}><Required en={"Contact"}/> {company.name}</a> for help.</p>}
 </>;
}
function Dashboard({user,leave,uncertain}:{user:Profile;uncertain:boolean;leave:(all:boolean,reset:boolean)=>Promise<void>}){
 const tr=useWords();
 const {choose}=useLanguage();
 const [profile,setProfile]=useState(user),[section,select]=useState("Bookings");
 const [notice,setNotice]=useState(""),[version,reload]=useState(0),[busy,setBusy]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 const {scope}=profile;
 const [owned,open]=useState<{id:string;scope:string}>();
 useEffect(()=>{heading.current?.focus();},[section]);
 async function logout(all=false,reset=false){
  setBusy(true);
  try{await leave(all,reset);}catch{setBusy(false);setNotice("Sign-out unconfirmed. Retry or check your session.");}
 }
 if(uncertain)return <section className="account-panel">
  <h1><Required en={"Session check unavailable"}/></h1>
  <p role="alert"><Required en={"Your account is hidden until we can verify your sign-in. Pending requests are kept for retry."}/></p>
  <button onClick={()=>window.dispatchEvent(new Event("account-check"))}><Required en={"Retry session check"}/></button>
 </section>;
 return <>
  <header className="account-heading"><div><p className="account-kicker"><Required en={"Customer account"}/></p>
   <h1 tabIndex={-1} ref={heading}>{profile.name||tr("My account")}</h1></div>
   <button disabled={busy} onClick={()=>void logout()}><Required en={"Sign out"}/></button></header>
  <Claim scope={scope} done={()=>{select("Bookings");reload(n=>n+1);setNotice("Booking saved to your account.");}}/>
  <div className="account-layout"><div className="account-tabs" role="group" aria-label={tr("Account sections")}>
   {sections.map(([name,Icon])=><button key={name} aria-pressed={name===section} onClick={()=>{select(name);open(undefined);setNotice("");}}>
    <Icon aria-hidden="true" size={19}/>{tr(name)}</button>)}</div>
   <section className="account-panel"><p role="status"><Feedback text={notice}/></p>
    {section==="Bookings"&&<History key={version} scope={scope} owned={owned} open={open}/>}
    {section==="Reviews"&&<Community mode="mine" scope={scope}/>}
    {section==="League"&&<Community mode="league" scope={scope}/>}
    {section==="Favourites"&&<Favourites scope={scope}/>}
    {section==="Profile"&&<><h2><Required en={"Profile"}/></h2><Form button="Save profile" fail={setNotice} submit={async fields=>{
     const next=await account<Profile>("profile",scope,{...fields,policy:profile.policy,revision:profile.revision,updates:fields.updates==="on"});
     setProfile(next);setNotice("Profile saved.");
    }}>
     <label><Required en={"Display name"}/><input name="name" autoComplete="nickname" maxLength={70} defaultValue={profile.name}/></label>
     <label>Phone (+94, optional)<input name="phone" type="tel" autoComplete="tel" pattern="[+]94[0-9]{9}" defaultValue={profile.phone??""}/></label>
     <p><Copy en={"Phone unverified. Changing it never adds bookings."}/></p>
     <label><Required en={"Preferred language"}/><select name="language" defaultValue={profile.language}>
      <option value="en">English</option><option value="si">සිංහල</option><option value="ta">தமிழ்</option></select></label>
     <button type="button" onClick={()=>choose(profile.language,false)}>{tr("Use saved language")}</button>
     <label><input type="checkbox" name="updates" defaultChecked={profile.updates}/> <Copy en={"Receive booking tips and optional marketing updates"}/></label>
    </Form></>}
    {section==="Security"&&<><h2><Required en={"Security"}/></h2><h3>Current session</h3>
     <p><Copy en={"Verified email · Signed in"}/> {localDate(profile.started)}. Access expires {localDate(profile.expires)} (Colombo).</p>
     <p><Copy en={"Sign out ends this session. Sign out everywhere ends all customer sessions for this account. Separately saved guest ticket links still work."}/></p>
     <div className="account-actions"><button disabled={busy} onClick={()=>void logout(true)}><Required en={"Sign out everywhere"}/></button>
     <button disabled={busy} onClick={()=>void logout(false,true)}><Required en={"Sign out and reset password"}/></button></div></>}
    {section==="Privacy & updates"&&<><Privacy profile={profile} save={setProfile}/><Inbox scope={scope} open={id=>{open({id,scope});select("Bookings");}}/></>}
   </section>
  </div>
 </>;
}
export function CustomerAccount(){
 const {choose}=useLanguage();
 const [state,setState]=useState<AccountState>(),[notice,setNotice]=useState(""),[reset,setReset]=useState(false);
 const channel=useRef<BroadcastChannel|null>(null);
 const scope=state?.scope;
 const [uncertain,hide]=useState(false);
 useEffect(()=>{
  let active=true,sequence=0;
  const check=async()=>{
   const attempt=++sequence;
   try{
    const current=await account<AccountState>("session");
    if(!active||sequence!==attempt)return;
    hide(false);
    if(scope&&scope!==current.scope){choose(guestLanguage(),false);clearSession("customer");setNotice("Session changed. Sign in again.");setState({signedOut:true});return;}
    if(!scope)setState(current);
   }catch(e){
    if(!active||sequence!==attempt)return;
    if(scope&&!(e instanceof AccountError&&e.denied)){hide(true);return;}
    hide(false);
    if(e instanceof AccountError&&e.denied&&scope){choose(guestLanguage(),false);clearSession("customer");}
    setNotice((e as Error).message);setState({signedOut:true});
   }
  };
  if(!state)void check();
  const refresh=()=>{if(scope)void check();};
  const timer=scope?setInterval(refresh,15000):undefined;
  const other=()=>{active=false;clearSession("customer");location.reload();};
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)other();};
  channel.current=new BroadcastChannel("bookey-customer");
  channel.current.onmessage=other;
  window.addEventListener("account-check",refresh);window.addEventListener("focus",refresh);window.addEventListener("pageshow",restore);
  return ()=>{active=false;clearInterval(timer);window.removeEventListener("account-check",refresh);window.removeEventListener("focus",refresh);
   window.removeEventListener("pageshow",restore);channel.current?.close();};
 },[scope,state,choose]);
 if(!state)return <p role="status"><Required en={"Checking your session…"}/></p>;
 return <>{state.mock&&<p className="account-kicker"><Copy en={"DEMO · MockAuth · Local delivery"}/></p>}
  {state.scope?<Dashboard key={state.scope} uncertain={uncertain} user={state as Profile} leave={async(all,recover)=>{
   const result=await account<AccountState>(all?"logoutAll":"logout",scope);
   hide(false);clearSession("customer");choose(guestLanguage(),false);channel.current?.postMessage("changed");
   setReset(recover);setNotice(result.providerPending?"Bookey access ended. Provider sign-out could not be confirmed.":"Signed out.");
   setState({signedOut:true,mock:state.mock});
  }}/>:<Access initial={reset?"forgot":"login"} notice={notice} complete={current=>{
   hide(false);clearPrivate();channel.current?.postMessage("changed");setNotice("");setState(current);
  }}/>}
 </>;
}
