"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {account,type AccountState} from "@/lib/customer/client";

type Row={venue:string};
type Snapshot={scope:string;rows:Row[];revision:number};
export type PublicIdentity=Snapshot&{current:()=>boolean;update:(rows:Row[])=>void;invalidate:()=>void};
const Context=createContext<PublicIdentity|null|undefined>(null);
export const usePublicAccount=()=>useContext(Context);

// One identity and one favourites snapshot per document, shared by sibling cards.
// Only the newest read may publish. A session transition also unmounts scoped forms.
export function PublicAccount({children,enabled}:{children:ReactNode;enabled:boolean}){
 const sequence=useRef(0);
 const [snapshot,set]=useState<Snapshot>();
 const clear=useCallback(()=>{sequence.current++;set(undefined);},[]);
 useEffect(()=>{
  if(!enabled)return;
  async function refresh(){
   const revision=++sequence.current;
   try{
    const scope=(await account<AccountState>("session")).scope??"";
    if(revision!==sequence.current)return;
    set(old=>old?.scope===scope?old:undefined);
    const rows=scope?await account<Row[]>("favourites",scope):[];
    if(revision===sequence.current)set({scope,rows,revision});
   }catch{
    if(revision===sequence.current)set({scope:"",rows:[],revision});
   }
  }
  const check=()=>void refresh();
  const change=()=>{set(undefined);check();};
  check();
  window.addEventListener("focus",check);
  window.addEventListener("pageshow",check);
  window.addEventListener("pagehide",clear);
  window.addEventListener("bookey-customer-changed",change);
  return ()=>{
   clear();
   window.removeEventListener("focus",check);
   window.removeEventListener("pageshow",check);
   window.removeEventListener("pagehide",clear);
   window.removeEventListener("bookey-customer-changed",change);
  };
 },[enabled,clear]);
 const current=()=>snapshot?.revision===sequence.current;
 const invalidate=()=>{if(current())clear();};
 const update=(rows:Row[])=>set(old=>old&&old.revision===snapshot?.revision?{...old,rows}:old);
 return <Context.Provider value={!enabled?null:snapshot?{...snapshot,current,update,invalidate}:undefined}>{children}</Context.Provider>;
}
