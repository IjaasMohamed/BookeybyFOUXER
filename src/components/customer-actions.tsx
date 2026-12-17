"use client";
import {Feedback,Required} from "@/i18n/provider";
import {useState,useEffect,useCallback,useRef} from "react";
import {account,AccountError,type AccountState} from "@/lib/customer/client";
import {usePublicAccount,type PublicIdentity} from "./public-account";

export function Favourite({venue}:{venue:string}){
 const identity=usePublicAccount();
 // Preserve the action row during hydration without exposing an unscoped button.
 if(identity===undefined)return <div><button disabled style={{visibility:"hidden"}} className="button button-quiet"><Required en={"Save to favourites"}/></button></div>;
 return identity?<FavouriteAction key={identity.scope} venue={venue} identity={identity}/>:null;
}
function FavouriteAction({venue,identity}:{venue:string;identity:PublicIdentity}){
 const [status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const saved=identity.rows.some(row=>row.venue===venue);
 async function save(){
  if(!identity.current()||busy)return;
  if(!identity.scope){setStatus("Sign in to save venues.");return;}
  setBusy(true);setStatus("");
  try{
   const rows=await account<{venue:string}[]>(saved?"remove":"save",identity.scope,{venue});
   if(!identity.current())return;
   identity.update(rows);
   setStatus(saved?"Removed from favourites.":"Saved to favourites.");
  }catch(e){
   if(e instanceof AccountError&&e.denied)identity.invalidate();
   else if(identity.current())setStatus((e as Error).message);
  }
  finally{setBusy(false);}
 }
 return <div><button disabled={busy} className="button button-quiet" onClick={()=>void save()}>{saved?"Remove favourite":<Required en={"Save to favourites"}/>}</button>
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
