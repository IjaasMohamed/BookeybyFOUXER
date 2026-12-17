"use client";
import {useEffect,useRef,useState} from "react";
import {useWords,Required} from "@/i18n/provider";
import {clearSession} from "@/lib/session-boundary";

type Prompt=Event&{prompt:()=>Promise<void>};

export function Installation(){
 const tr=useWords();
 const [offer,setOffer]=useState<Prompt>();
 const [supported,support]=useState(false),[offline,setOffline]=useState(false);
 const [ready,setReady]=useState(false),[updating,setUpdating]=useState(false);
 const [waiting,setWaiting]=useState<ServiceWorker>(),[error,fail]=useState(false);
 const registration=useRef<ServiceWorkerRegistration|null>(null);
 const watch=useRef<(r:ServiceWorkerRegistration)=>void>(()=>{});
 useEffect(()=>{
  const events=new AbortController(),opts={signal:events.signal};
  const connect=()=>setOffline(!navigator.onLine);
  connect();
  window.addEventListener("online",connect,opts);
  window.addEventListener("offline",connect,opts);
  window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();setOffer(e as Prompt);},opts);
  window.addEventListener("appinstalled",()=>setOffer(undefined),opts);
  const sensitive=()=>/^\/(account|ticket|manage|reserve|admin|business)(?:\/|$)/.test(location.pathname);
  // Redact any retained document before taking a back/forward snapshot.
  window.addEventListener("pagehide",e=>{
   if(e.persisted&&sensitive())document.documentElement.dataset.locked="true";
  },opts);
  window.addEventListener("pageshow",e=>{
   if(e.persisted&&document.documentElement.dataset.locked)location.reload();
  },opts);
  const channel=new BroadcastChannel("bookey-customer");
  channel.onmessage=()=>{
   if(location.pathname==="/account")return; // Account has its own scope guard.
   clearSession("customer");
   window.dispatchEvent(new Event("bookey-customer-changed"));
   if(["/ticket","/manage"].includes(location.pathname)||document.querySelector(".booking-ticket")){
    document.documentElement.dataset.locked="true";location.replace("/account");
   }
  };
  if("serviceWorker" in navigator){
   const workers=navigator.serviceWorker;

   watch.current=r=>{
    if(events.signal.aborted||registration.current===r)return;
    registration.current=r;
    function check(){
     setReady(!!r.active);
     if(r.waiting&&r.active)setWaiting(r.waiting);
    }
    function installing(){
     const worker=r.installing;
     worker?.addEventListener("statechange",()=>{
      if(worker.state==="redundant"){fail(true);setWaiting(undefined);}
      check();
     },opts);
    }
    check();installing();
    r.addEventListener("updatefound",installing,opts);
   };
   workers.getRegistration("/").then(r=>{if(!events.signal.aborted){support(true);if(r)watch.current(r);}}).catch(()=>fail(true));
   workers.addEventListener("controllerchange",()=>{
    setWaiting(undefined);setReady(true);
   },opts);
  }
  return ()=>{events.abort();channel.close();registration.current=null;};
 },[]);
 async function enable(){
  fail(false);setUpdating(false);
  try{
   if(registration.current)await registration.current.update();
   else watch.current(await navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}));
  }catch{fail(true);}
 }
 return <>
  {offline&&<aside className="connectivity" role="status"><Required en="Offline. Connect to check availability and make changes."/></aside>}
  {waiting&&<aside className="connectivity" role="status"><Required en="Update available"/> <button type="button" onClick={()=>{
   setUpdating(true);waiting.postMessage("apply");
  }}><Required en="Apply update"/></button></aside>}
  <details className="install"><summary><Required en="Install Bookey"/></summary>
   {offer?<button type="button" onClick={()=>{setOffer(undefined);void offer.prompt().catch(()=>fail(true));}}><Required en="Install Bookey"/></button>:
    <p><Required en="Open your browser menu and choose Install or Add to Home Screen if available."/></p>}
   {supported&&<button type="button" onClick={enable}>{tr(ready?"Check for updates":"Enable offline page")}</button>}
   <p role="status">{error?tr("Offline page unavailable"):updating&&!waiting?tr("Updated. Your current form is still open."):ready?tr("Offline page ready"):""}</p>
  </details>
 </>;
}
