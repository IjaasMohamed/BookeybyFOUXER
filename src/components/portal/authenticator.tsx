"use client";
import {useWords,Copy,Feedback,Required} from "@/i18n/provider";
import {useEffect,useRef,useState} from "react";
import {TicketQr} from "@/components/ticket-qr";
import {portal,PortalRequestError} from "./forms";

type Setup={version:string;uri:string;secret:string};
export type Security="on"|"off"|"pending"|"challenge";
export function Authenticator({status,refresh,version,incomplete}:{status:Security;version?:string;incomplete:(message:string)=>void;refresh:()=>Promise<void>}){
 const tr=useWords();
 const [setup,setSetup]=useState<Setup>();
 const [confirm,setConfirm]=useState(false);
 const [error,fail]=useState("");
 const [busy,setBusy]=useState(false);
 const code=useRef<HTMLInputElement>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 const challenge=status==="challenge";
 const pending=status==="pending"||!!setup;
 useEffect(()=>{
  if(challenge||setup)code.current?.focus();
  else if(confirm)heading.current?.focus();
 },[challenge,setup,confirm]);
 async function run(step:"start"|"verify"|"cancel"|"remove"){
  if(busy)return;
  setBusy(true);fail("");
  try{
   const value=step==="verify"?code.current?.value:undefined;
   if(code.current)code.current.value="";
   const data=await portal<Setup>("authenticator",{step,code:value,version:setup?.version??version});
   if(step==="start"){setSetup(data);return;}
   setSetup(undefined);setConfirm(false);
   heading.current?.focus();
   await refresh();
  }catch(e){
   if(e instanceof PortalRequestError&&e.removed){incomplete(e.message);return;}
   if(e instanceof PortalRequestError&&e.status===409){
    setSetup(undefined);setConfirm(false);await refresh();
   }
   fail((e as Error).message);code.current?.focus();
  }
  finally{setBusy(false);}
 }
 const content=<section aria-labelledby="factor-heading" className="authenticator">
  <h2 ref={heading} tabIndex={-1} id="factor-heading">{tr(challenge?"Verify your sign-in":"Authenticator app")}</h2>
  {challenge?<p><Required en={"Enter the current six-digit code from your authenticator app to open your workspace."}/></p>
   :pending?<><p><Copy en={"Setup in progress. Verification is still off."}/></p>
    {setup?<><p><Copy en={"Scan this QR code in your authenticator app or enter the setup key manually. Keep both private."}/></p>
     <div data-sensitive=""><TicketQr payload={setup.uri} label={tr("Private authenticator setup QR code")}/>
      <p><Required en={"Setup key"}/></p><code>{setup.secret}</code></div></>
      :<p><Copy en={"Use the app you started setting up, or cancel and start again for a new key."}/></p>}</>
   :status==="on"?<><p><Copy en={"On · Sign-in requires an authenticator code."}/></p>
    {confirm?<><p><Copy en={"Removing your authenticator signs you out. Your next sign-in will require only your password."}/></p>
     <button disabled={busy} onClick={()=>void run("remove")}><Required en={"Confirm removal"}/></button>
     <button disabled={busy} onClick={()=>setConfirm(false)}><Required en={"Keep authenticator"}/></button></>
     :<button onClick={()=>setConfirm(true)}><Required en={"Remove authenticator"}/></button>}</>
   :<><p><Copy en={"Off · Add a second step to your sign-in with an authenticator app."}/></p>
     <button disabled={busy} onClick={()=>void run("start")}><Required en={"Set up authenticator"}/></button></>}
  {(pending||challenge)&&<form onSubmit={e=>{e.preventDefault();void run("verify");}}>
   <label><Required en={"Authenticator code"}/><input data-sensitive="" type="password" ref={code} autoComplete="one-time-code"
    inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} readOnly={busy}/></label>
   <button type="submit" disabled={busy}>{tr(challenge?"Verify and continue":"Verify and turn on")}</button>
   {pending&&<button type="button" disabled={busy} onClick={()=>void run("cancel")}><Required en={"Cancel setup"}/></button>}
  </form>}
  {error&&<p role="alert"><Feedback text={error}/></p>}
 </section>;
 return challenge?content:<details className="account-security"><summary><Required en={"Account security"}/></summary>{content}</details>;
}
