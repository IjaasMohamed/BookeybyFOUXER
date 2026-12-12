"use client";
import { useCallback,useEffect,useState } from "react";
import { BrandLogo,FouxerLogo } from "@/components/brand";
import { CompanyLinks } from "@/components/public-shell";
import { company } from "@/config/company";
import { Venues } from "./venues";
import {Support,BusinessView} from "./platform-access";
import {Finance} from "./subscription-admin";
import { Admin } from "./admin";
import { Form,Field,portal } from "./forms";
type Session={state:string;actor?:string};
export function Workspace({area}:{area:"admin"|"business"}) {
  const [state,setState]=useState("loading"),[actor,setActor]=useState("");
  const [message,setMessage]=useState("");
  const [email,setEmail]=useState("");
  useEffect(()=>{portal<Session>("session").then(r=>{setState(r.state);setActor(r.actor??"");}).catch(()=>setState("login"));},[]);
  const platform=["admin","finance","support","view"].includes(state);
  useEffect(()=>{
    if(!platform)return;
    let active=true,timer:ReturnType<typeof setTimeout>;
    async function verify(){
      try{
        const next=await portal<Session>("session");
        if(active&&(next.state!==state||next.actor!==actor)){
          setState(next.state);setActor(next.actor??"");setMessage("Workspace permissions changed.");
        }
      }catch{if(active)setState("paused");}
      if(active)timer=setTimeout(verify,4000);
    }
    timer=setTimeout(verify,4000);
    return ()=>{active=false;clearTimeout(timer);};
  },[platform,state,actor]);
  const accessChanged=useCallback(()=>{setState("paused");setMessage("");},[]);
  async function checkAccess(){
    try{
      const result=await portal<Session>("session");
      setActor(result.actor??"");setMessage("");
      setState(result.state==="inactive"?"paused":result.state);
    }catch{setMessage("Access check failed. Try again or sign in.");}
  }
  const heading=area==="admin"?company.name+" administration":"Business workspace";
  const logout=async()=>{await portal("logout");setState("login");setMessage("");};
  return <main id="main" className="frame portal" tabIndex={-1}><header><h1>{heading}</h1>
    {(platform||["business","change","paused"].includes(state))&&<button onClick={()=>logout().catch(()=>setMessage("Sign-out unavailable"))}>Sign out</button>}</header>
    <p role="status" aria-live="polite">{message}</p>
    {state==="loading" && <p>Checking session…</p>}
    {state==="login" && <section><BrandLogo/><h2>Sign in</h2><Form button="Sign in" fail={setMessage} submit={async f=>{
      const result=await portal<Session>("login",f);setEmail(f.email);setActor(result.actor??"");setState(result.state);
    }}><Field name="email" label="Email" type="email" autoComplete="username"/><Field name="password" label="Password" type="password" autoComplete="current-password"/></Form>
    <p>Accounts are issued by {company.name}. Contact us to join.</p><CompanyLinks/></section>}
    {state==="change" && <section><h2>Change your temporary password</h2><Form button="Save new password" fail={setMessage} submit={async f=>{
      await portal("change",f);setState("login");setMessage("Password changed. Sign in again.");
    }}><Field name="email" label="Email" type="email" defaultValue={email} autoComplete="username"/>
    <Field name="password" label="Temporary password" type="password" autoComplete="current-password"/>
    <Field name="next" label="New password (14 or more characters)" type="password" autoComplete="new-password"/></Form></section>}
    {state==="admin" && area==="admin" && <Admin actor={actor} fail={setMessage} enter={()=>{setMessage("");setState("view");}}/>}
    {state==="finance"&&area==="admin"&&<Finance actor={actor}/>}
    {state==="support"&&area==="admin"&&<Support/>}
    {state==="view"&&area==="admin"&&<BusinessView exit={()=>{setMessage("Read-only view ended.");setState("admin");}}/>}
    {state==="business" && area==="business" && <Venues onAccess={accessChanged} actor={actor} fail={setMessage}/>}
    {((state==="business"&&area==="admin")||(platform&&area==="business"))&&<p>Open your <a href={platform?"/admin":"/business"}>assigned workspace</a>.</p>}
    {state==="paused"&&<section className="access-paused"><h2>Workspace access changed</h2>
     <p role="alert">The calendar is paused. Your account or venue permissions have changed.</p>
     <button onClick={()=>void checkAccess()}>Check access</button><CompanyLinks/></section>}
    {["expired","inactive","denied"].includes(state)&&<section>{state==="inactive"&&<FouxerLogo/>}<h2>{state==="expired"?"Temporary credentials expired":"Account access unavailable"}</h2><CompanyLinks/><button onClick={()=>setState("login")}>Return to sign in</button></section>}
  </main>;
}
