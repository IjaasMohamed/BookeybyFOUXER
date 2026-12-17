"use client";
import {clearSession} from "@/lib/session-boundary";
import {Copy,Feedback,useWords,Required} from "@/i18n/provider";
import { useCallback,useEffect,useRef,useState } from "react";
import { BrandLogo,FouxerLogo } from "@/components/brand";
import { CompanyLinks } from "@/components/public-shell";
import { company } from "@/config/company";
import { Venues } from "./venues";
import {Support,BusinessView,type ViewScope} from "./platform-access";
import {Finance} from "./subscription-admin";
import { Admin } from "./admin";
import {Authenticator,type Security} from "./authenticator";
import { Form,Field,portal,PortalRequestError } from "./forms";
type Session={version?:string;state:string;security?:Security;actor?:string;view?:ViewScope};
export function Workspace({area}:{area:"admin"|"business"}) {
  const [{state,actor="",view,version,security="off"},setSession]=useState<Session>({state:"loading"});
  // A session refresh started before sign-out must never reopen the workspace.
  const revision=useRef(0);
  const channel=useRef<BroadcastChannel|null>(null);
  const [message,setMessage]=useState("");
  const [email,setEmail]=useState("");
  useEffect(()=>{portal<Session>("session").then(setSession).catch(()=>setSession({state:"login"}));},[]);
  useEffect(()=>{
    const peer=new BroadcastChannel("bookey-portal");
    channel.current=peer;
    peer.onmessage=()=>{
      clearSession("portal");
      document.documentElement.dataset.locked="true";
      location.reload();
    };
    return ()=>{peer.close();channel.current=null;};
  },[]);
  const platform=["admin","finance","support","view"].includes(state);
  useEffect(()=>{
    if(!platform)return;
    let active=true,timer:ReturnType<typeof setTimeout>;
    async function verify(){
      const pending=revision.current;
      try{
        const next=await portal<Session>("session");
        if(active&&pending===revision.current&&(next.state!==state||next.actor!==actor||
          next.view?.entry!==view?.entry||next.view?.name!==view?.name)){
          setSession(next);setMessage("Workspace permissions changed.");
        }
      }catch{if(active&&pending===revision.current)setSession({state:"paused"});}
      if(active)timer=setTimeout(verify,4000);
    }
    timer=setTimeout(verify,4000);
    return ()=>{active=false;clearTimeout(timer);};
  },[platform,state,actor,view,version]);
  const accessChanged=useCallback(()=>{setSession({state:"paused"});setMessage("");},[]);
  async function checkAccess(){
    const pending=++revision.current;
    try{
      const result=await portal<Session>("session");
      if(pending!==revision.current)return;
      setSession(result.state==="inactive"?{state:"paused"}:result);setMessage("");
    }catch(e){
      if(pending!==revision.current)return;
      if(e instanceof PortalRequestError&&e.status===401)setSession({state:"login"});
      else setSession({state:"paused"});
      setMessage("Access check failed. Try again or sign in.");
    }
  }
  const tr=useWords();
 const heading=area==="admin"?company.name+" "+tr("administration"):tr("Business workspace");
  const incomplete=(msg:string)=>{setSession({state:"signout"});setMessage(msg);};
  const workspaceKey=actor+(security==="on"?version:"password");
  const logout=async()=>{
    revision.current++;
    setSession({state:"signingOut"});setMessage("Signing out…");
    await portal("logout");clearSession("portal");
    // Only the sending channel is excluded from delivery. Reuse this tab’s listener.
    channel.current?.postMessage("logout");
    setSession({state:"login"});setMessage("");
  };
  return <main id="main" className="frame portal" data-workspace={area} tabIndex={-1}><header><h1>{heading}</h1>
    {(platform||["business","change","paused","challenge","signout"].includes(state))&&<button onClick={()=>logout().catch(()=>incomplete("Sign-out incomplete. Retry Sign out before leaving."))}><Required en={"Sign out"}/></button>}</header>
    <p role="status" aria-live="polite"><Feedback text={message}/></p>
    {state==="loading" && <p><Required en={"Checking session…"}/></p>}
    {state==="login" && <section><BrandLogo/><h2><Required en={"Sign in"}/></h2><Form button="Sign in" fail={setMessage} submit={async f=>{
      const result=await portal<Session>("login",f);setEmail(f.email);setSession(result);
    }}><Field name="email" label="Email" type="email" autoComplete="username"/><Field name="password" label="Password" type="password" autoComplete="current-password"/></Form>
    <p><Copy en={"Accounts are issued by"}/> {company.name}<Copy en={". Contact us to join."}/></p><CompanyLinks/></section>}
    {state==="challenge"&&<Authenticator version={version} incomplete={incomplete} status="challenge" refresh={async()=>{
      await checkAccess();document.getElementById("main")?.focus();
    }}/>}
    {((area==="business"&&state==="business")||(area==="admin"&&platform&&state!=="view"))&&
     <Authenticator version={version} incomplete={incomplete} key={actor} status={security} refresh={checkAccess}/>}
    {state==="change" && <section><h2><Required en={"Change your temporary password"}/></h2><Form button="Save new password" fail={setMessage} submit={async f=>{
      await portal("change",f);setSession({state:"login"});setMessage("Password changed. Sign in again.");
    }}><Field name="email" label="Email" type="email" defaultValue={email} autoComplete="username"/>
    <Field name="password" label="Temporary password" type="password" autoComplete="current-password"/>
    <Field name="next" label="New password (14 or more characters)" type="password" autoComplete="new-password"/></Form></section>}
    {state==="admin" && area==="admin" && <Admin key={workspaceKey} actor={actor} fail={setMessage} enter={checkAccess}/>}
    {state==="finance"&&area==="admin"&&<Finance key={workspaceKey} actor={actor}/>}
    {state==="support"&&area==="admin"&&<Support key={workspaceKey}/>}
    {state==="view"&&area==="admin"&&view&&<BusinessView scope={view} exit={()=>{void checkAccess();}}/>}
    {state==="business" && area==="business" && <Venues key={workspaceKey} onAccess={accessChanged} actor={actor} fail={setMessage}/>}
    {((state==="business"&&area==="admin")||(platform&&area==="business"))&&<p>Open your <a href={platform?"/admin":"/business"}>assigned workspace</a>.</p>}
    {state==="paused"&&<section className="access-paused"><h2><Required en={"Workspace access changed"}/></h2>
     <p role="alert"><Required en={"The calendar is paused. Your account or venue permissions have changed."}/></p>
     <button onClick={()=>void checkAccess()}><Required en={"Check access"}/></button><CompanyLinks/></section>}
    {["expired","inactive","denied"].includes(state)&&<section>{state==="inactive"&&<FouxerLogo/>}<h2>{tr(state==="expired"?"Temporary credentials expired":"Account access unavailable")}</h2><CompanyLinks/><button onClick={()=>setSession({state:"login"})}><Required en={"Return to sign in"}/></button></section>}
  </main>;
}
