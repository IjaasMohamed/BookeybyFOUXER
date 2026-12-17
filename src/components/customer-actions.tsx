"use client";
import {Feedback,Required} from "@/i18n/provider";
import {useState,useEffect,useCallback,useRef} from "react";
import {account,AccountError,type AccountState} from "@/lib/customer/client";

export function Favourite({venue}:{venue:string}){
 const [status,setStatus]=useState("");
 const [saved,setSaved]=useState(false);
 useEffect(()=>{
  let active=true;
  async function read(){
   const {scope}=await account<AccountState>("session");
   const rows=scope?await account<{venue:string}[]>("favourites",scope):[];
   if(active)setSaved(rows.some(x=>x.venue===venue));
  }
  const refresh=()=>void read().catch(()=>{});
  refresh();window.addEventListener("focus",refresh);window.addEventListener("bookey-saved",refresh);
  return ()=>{active=false;window.removeEventListener("focus",refresh);window.removeEventListener("bookey-saved",refresh);};
 },[venue]);
 async function save(){
  try{
   const {scope}=await account<AccountState>("session");
   if(!scope){setStatus("Sign in to save venues.");return;}
   await account(saved?"remove":"save",scope,{venue});setSaved(!saved);setStatus(saved?"Removed from favourites.":"Saved to favourites.");window.dispatchEvent(new Event("bookey-saved"));
  }catch(e){setStatus((e as Error).message);}
 }
 return <div><button className="button button-quiet" onClick={()=>void save()}>{saved?"Remove favourite":<Required en={"Save to favourites"}/>}</button>
  {status&&<p role="status"><Feedback text={status}/> <a href="/account"><Required en={"My account"}/></a></p>}</div>;
}

type Choice={scope:string;save:boolean;required:boolean};
export function ConfirmBooking({enabled,busy,confirm}:{enabled:boolean;busy:boolean;confirm:(scope:string,version?:number)=>Promise<void>}){
 const [terms,setTerms]=useState<{version:number;body:string}|null>();
 const [agree,setAgree]=useState(false);
 const [changed,setChanged]=useState(false);
 const [retry,refreshTerms]=useState(0);
 useEffect(()=>{
  let active=true;
  fetch("/api/notices",{cache:"no-store"}).then(async r=>{
   if(r.ok){const data=await r.json();if(active){setTerms(data.booking??null);if(data.booking)setChanged(false);}}
  }).catch(()=>{});
  return ()=>{active=false;};
 },[retry]);
 const [choice,choose]=useState<Choice>({scope:"",save:false,required:false});
 const revision=useRef({check:0});
 const refresh=useCallback(async(force=false)=>{
  const check=++revision.current.check;
  let scope="";
  try{scope=(await account<AccountState>("session")).scope??"";}
  catch(e){
   if(!force&&!(e instanceof AccountError&&e.denied))return;
  }
  if(check!==revision.current.check)return;
  choose(old=>force||old.scope!==scope?{scope,save:false,required:force||old.save||old.required}:old);
 },[]);
 useEffect(()=>{
  if(!enabled)return;
  const pending=revision.current;
  const check=()=>void refresh();
  const channel=new BroadcastChannel("bookey-customer");
  channel.onmessage=check;window.addEventListener("focus",check);check();
  return ()=>{pending.check++;channel.close();window.removeEventListener("focus",check);};
 },[enabled,refresh]);
 async function submit(){
  if(choice.required||busy||changed||terms===undefined||(terms&&!agree))return;
  try{await confirm(choice.save?choice.scope:"",terms?.version);}
  catch(e){
   if(e instanceof Error&&e.message==="terms_changed"){
    setAgree(false);setTerms(undefined);setChanged(true);
    return;
   }
   if(e instanceof AccountError&&e.denied){
    choose({scope:"",save:false,required:true});
    await refresh(true);
   }
  }
 }
 return <>
  {choice.required&&<div role="alert">
   <p><Required en={"Your sign-in changed. Your hold is still open. Choose again before confirming."}/></p>
   <button className="button button-quiet" disabled={busy} onClick={()=>choose({...choice,required:false,save:false})}><Required en={"Continue as guest"}/></button>
  </div>}
  {choice.scope&&<label><input type="checkbox" disabled={busy} checked={choice.save}
   onChange={e=>choose({...choice,required:false,save:e.target.checked})}/> <Required en={"Save this booking to my account on confirmation"}/></label>}
  {changed&&<p role="alert"><Required en="Booking terms changed. Refresh terms and review them before confirming."/></p>}
  {terms&&<><h3><Required en="Booking terms"/> · v{terms.version}</h3><p lang="en">{terms.body}</p>
   <label><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> <Required en="I agree to these booking terms"/></label></>}
  {(changed||terms!==null)&&<button className="button button-quiet" disabled={busy} onClick={()=>{setAgree(false);setTerms(undefined);refreshTerms(n=>n+1);}}><Required en="Refresh terms"/></button>}
  {(changed||terms!==undefined)&&<button className="button button-primary" disabled={busy||changed||choice.required||!!terms&&!agree} onClick={()=>void submit()}><Required en={"Confirm pay-at-venue booking"}/></button>}
 </>;
}
